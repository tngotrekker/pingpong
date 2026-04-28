/**
 * ffmpeg.wasm orchestration: trim each kick to a 6s 1920×1080 H.264 clip with
 * overlays, encode the bio intro card as a 3s silent video, then concat the
 * sequence into one MP4 sized for the X free-tier limits (≤140s, ≤512MB).
 *
 * Performance notes:
 *  - ffmpeg.wasm is ~24× slower than native. We use -preset ultrafast and
 *    keep total output ≤140s so encode time stays bounded to the final reel
 *    length, not the source length.
 *  - Single-threaded core to avoid the SharedArrayBuffer / COOP+COEP setup;
 *    static-server-friendly. A multi-thread core is a future option.
 *  - Sources are loaded into the wasm FS one at a time and removed before the
 *    next is loaded, to stay under the Safari ~500MB / Chrome ~1GB ceiling.
 */

const Pipeline = (() => {
  const CORE_VERSION = '0.12.6';
  const CORE_BASE = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`;

  const TARGET_W = 1920, TARGET_H = 1080;
  const CLIP_LEN = 6.0;            // seconds per kick clip
  const PRE_ROLL = 1.5;            // seconds before the marked contact moment
  const FPS = 30;
  const X_FREE_MAX_SEC = 140;
  const INTRO_LEN = 3.0;

  let ffmpegInstance = null;
  let cancelled = false;

  function emit(progress, msg) {
    if (Pipeline.onProgress) Pipeline.onProgress(progress, msg);
  }

  async function load() {
    if (ffmpegInstance) return ffmpegInstance;
    emit(0.01, 'Loading ffmpeg core…');
    const { FFmpeg } = window.FFmpegWASM || window;
    if (!FFmpeg) throw new Error('FFmpeg global not found — check that ffmpeg.js loaded.');
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => {
      if (Pipeline.onLog) Pipeline.onLog(message);
    });
    const { toBlobURL } = window.FFmpegUtil || window;
    if (!toBlobURL) throw new Error('FFmpeg util global not found — check that util.js loaded.');
    await ffmpeg.load({
      coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm')
    });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  }

  function escFilter(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
  }

  function buildClipFilter({ overlayLabel, identifier }) {
    const parts = [
      `scale=${TARGET_W}:${TARGET_H}:force_original_aspect_ratio=decrease`,
      `pad=${TARGET_W}:${TARGET_H}:(ow-iw)/2:(oh-ih)/2:black`,
      `setsar=1`
    ];
    if (overlayLabel) parts.push(overlayLabel);
    if (identifier) parts.push(identifier);
    return parts.join(',');
  }

  async function writeBlob(ffmpeg, name, blob) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    await ffmpeg.writeFile(name, buf);
  }

  async function encodeIntroCard(ffmpeg, bio) {
    emit(0.05, 'Rendering intro card…');
    const canvas = Template.renderIntroCard(bio);
    const pngBlob = await Template.canvasToPngBlob(canvas);
    await writeBlob(ffmpeg, 'intro.png', pngBlob);
    const args = [
      '-loop', '1', '-t', String(INTRO_LEN), '-i', 'intro.png',
      '-f', 'lavfi', '-t', String(INTRO_LEN), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
      '-vf', `scale=${TARGET_W}:${TARGET_H},format=yuv420p,fps=${FPS}`,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
      '-pix_fmt', 'yuv420p', '-shortest', '-movflags', '+faststart',
      'intro.mp4'
    ];
    await ffmpeg.exec(args);
    await ffmpeg.deleteFile('intro.png');
  }

  async function encodeOneClip(ffmpeg, sourceName, marker, clipIndex, isFirst, bio) {
    const start = Math.max(0, marker.t - PRE_ROLL);
    const overlayLabel = Template.overlayFilter({
      distance: marker.distance,
      hangtime: marker.hangtime,
      type: marker.type
    });
    const identifier = isFirst ? Template.identifierFilter({
      jersey: bio.jersey,
      anchorX: marker.anchorX,
      anchorY: marker.anchorY
    }) : null;

    const vf = buildClipFilter({
      overlayLabel: overlayLabel ? escapeKnown(overlayLabel) : null,
      identifier: identifier ? escapeKnown(identifier) : null
    });

    const out = `clip_${String(clipIndex).padStart(3, '0')}.mp4`;
    const args = [
      '-ss', start.toFixed(3),
      '-t', String(CLIP_LEN),
      '-i', sourceName,
      '-vf', vf,
      '-r', String(FPS),
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
      '-t', String(CLIP_LEN),
      '-movflags', '+faststart',
      out
    ];
    await ffmpeg.exec(args);
    return out;
  }

  // drawtext / drawbox filters arrive already-escaped from Template; we only
  // need to ensure they are safe to embed inside the comma-joined filterchain.
  function escapeKnown(filterFragment) {
    return filterFragment;
  }

  async function concatClips(ffmpeg, clipNames, outputName) {
    emit(0.92, 'Concatenating final reel…');
    const list = clipNames.map(n => `file '${n}'`).join('\n') + '\n';
    await ffmpeg.writeFile('list.txt', new TextEncoder().encode(list));
    await ffmpeg.exec([
      '-f', 'concat', '-safe', '0', '-i', 'list.txt',
      '-c', 'copy', '-movflags', '+faststart', outputName
    ]);
    await ffmpeg.deleteFile('list.txt');
  }

  function totalRenderedLength(markerCount) {
    return INTRO_LEN + markerCount * CLIP_LEN;
  }

  function maxKicksUnderXLimit() {
    return Math.floor((X_FREE_MAX_SEC - INTRO_LEN) / CLIP_LEN);
  }

  /**
   * Render the X cut.
   *
   * @param {Object} opts
   * @param {Array} opts.markers - [{ sourceId, t, distance, hangtime, type, anchorX, anchorY }]
   * @param {Map} opts.sources - sourceId → File
   * @param {Object} opts.bio
   * @returns {Promise<Blob>} MP4 blob
   */
  async function render({ markers, sources, bio }) {
    cancelled = false;
    if (!markers.length) throw new Error('No kicks marked.');
    const cap = maxKicksUnderXLimit();
    if (markers.length > cap) {
      throw new Error(`Too many kicks for X free tier — max ${cap} clips fit under 140s. Trim the list and try again.`);
    }
    const ffmpeg = await load();

    await encodeIntroCard(ffmpeg, bio);
    if (cancelled) throw new Error('Cancelled');

    const bySource = new Map();
    markers.forEach((m, originalIdx) => {
      if (!bySource.has(m.sourceId)) bySource.set(m.sourceId, []);
      bySource.get(m.sourceId).push({ ...m, originalIdx });
    });

    const clipFiles = ['intro.mp4'];
    let processed = 0;

    for (const [sourceId, sourceMarkers] of bySource.entries()) {
      const file = sources.get(sourceId);
      if (!file) throw new Error(`Source file missing for marker(s) — re-add the file.`);
      const sourceName = `src_${sourceId}.mp4`;
      emit(0.10 + 0.05 * processed / markers.length, `Loading source: ${file.name}`);
      await writeBlob(ffmpeg, sourceName, file);

      for (const m of sourceMarkers) {
        if (cancelled) throw new Error('Cancelled');
        const isFirst = m.originalIdx === 0;
        emit(
          0.15 + 0.75 * (processed / markers.length),
          `Encoding clip ${processed + 1}/${markers.length}: ${m.distance ? m.distance + ' yd' : '(no distance)'}…`
        );
        const out = await encodeOneClip(ffmpeg, sourceName, m, processed, isFirst, bio);
        clipFiles.push(out);
        processed++;
      }

      await ffmpeg.deleteFile(sourceName);
    }

    if (cancelled) throw new Error('Cancelled');

    // Re-order clips by markers' rendered order (markers[0] first, etc.).
    // markers were already in user-defined display order; processed sequentially
    // per-source, so we must rebuild the concat list in display order.
    const orderedClips = ['intro.mp4'];
    markers.forEach((m, i) => {
      orderedClips.push(`clip_${String(i).padStart(3, '0')}.mp4`);
    });

    const outputName = (sanitize(bio.name || 'kicker') + '-X-cut.mp4').toLowerCase();
    await concatClips(ffmpeg, orderedClips, outputName);

    emit(0.97, 'Reading output…');
    const data = await ffmpeg.readFile(outputName);
    const blob = new Blob([data.buffer], { type: 'video/mp4' });

    // Cleanup
    for (const f of orderedClips) {
      try { await ffmpeg.deleteFile(f); } catch {}
    }
    try { await ffmpeg.deleteFile(outputName); } catch {}

    emit(1.0, 'Done.');
    return { blob, filename: outputName };
  }

  function sanitize(s) {
    return String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  }

  function cancel() {
    cancelled = true;
    if (ffmpegInstance) {
      try { ffmpegInstance.terminate(); } catch {}
      ffmpegInstance = null;
    }
  }

  return {
    render,
    cancel,
    totalRenderedLength,
    maxKicksUnderXLimit,
    onProgress: null,
    onLog: null,
    constants: { TARGET_W, TARGET_H, CLIP_LEN, PRE_ROLL, FPS, X_FREE_MAX_SEC, INTRO_LEN }
  };
})();
