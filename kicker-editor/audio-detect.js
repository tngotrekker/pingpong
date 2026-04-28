/**
 * Web Audio peak detection for kick-impact moments.
 *
 * Strategy: decode the audio track, compute short-window RMS, find local maxima
 * above (mean + N·stddev) with a refractory period so cheering and crowd noise
 * don't yield clustered false positives. The next peak within 1.5–6 s after a
 * candidate kick is treated as a probable ball-landing transient and used to
 * pre-fill hangtime.
 */

const AudioDetect = (() => {
  const WINDOW_SEC = 0.04;        // 40 ms RMS windows
  const REFRACTORY_SEC = 1.5;     // min time between successive kick markers
  const HANGTIME_MIN = 1.2;       // shortest plausible hangtime
  const HANGTIME_MAX = 6.0;       // longest plausible hangtime
  const SIGMA_THRESHOLD = 4.0;    // peak must exceed mean + N*stddev

  async function decodeFromFile(file) {
    const buf = await file.arrayBuffer();
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(
      1, 44100, 44100
    );
    return await ctx.decodeAudioData(buf.slice(0));
  }

  function computeRMSEnvelope(audioBuffer) {
    const sampleRate = audioBuffer.sampleRate;
    const winSize = Math.max(1, Math.floor(WINDOW_SEC * sampleRate));
    const channels = audioBuffer.numberOfChannels;
    const frameCount = audioBuffer.length;
    const outLen = Math.floor(frameCount / winSize);
    const out = new Float32Array(outLen);

    const buf0 = audioBuffer.getChannelData(0);
    const buf1 = channels > 1 ? audioBuffer.getChannelData(1) : null;

    for (let i = 0; i < outLen; i++) {
      let sumSq = 0;
      const start = i * winSize;
      for (let j = 0; j < winSize; j++) {
        const a = buf0[start + j] || 0;
        const b = buf1 ? (buf1[start + j] || 0) : a;
        const s = (a + b) * 0.5;
        sumSq += s * s;
      }
      out[i] = Math.sqrt(sumSq / winSize);
    }
    return { env: out, sampleRate, winSize, hopSec: winSize / sampleRate };
  }

  function findPeaks(envelope, hopSec) {
    const env = envelope;
    const n = env.length;
    if (n < 4) return [];

    let mean = 0;
    for (let i = 0; i < n; i++) mean += env[i];
    mean /= n;
    let varSum = 0;
    for (let i = 0; i < n; i++) {
      const d = env[i] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / n);
    const threshold = mean + SIGMA_THRESHOLD * std;

    const refractoryFrames = Math.max(1, Math.floor(REFRACTORY_SEC / hopSec));
    const peaks = [];
    let lastPeakIdx = -Infinity;

    for (let i = 1; i < n - 1; i++) {
      const v = env[i];
      if (v < threshold) continue;
      if (v <= env[i - 1] || v < env[i + 1]) continue;
      if (i - lastPeakIdx < refractoryFrames) {
        if (v > env[lastPeakIdx]) {
          peaks[peaks.length - 1] = { idx: i, t: i * hopSec, amp: v };
          lastPeakIdx = i;
        }
        continue;
      }
      peaks.push({ idx: i, t: i * hopSec, amp: v });
      lastPeakIdx = i;
    }
    return peaks;
  }

  function pairKicksWithLandings(peaks) {
    const out = [];
    for (let i = 0; i < peaks.length; i++) {
      const kick = peaks[i];
      let hangtime = null;
      for (let j = i + 1; j < peaks.length; j++) {
        const dt = peaks[j].t - kick.t;
        if (dt < HANGTIME_MIN) continue;
        if (dt > HANGTIME_MAX) break;
        hangtime = +dt.toFixed(2);
        break;
      }
      out.push({ t: +kick.t.toFixed(3), amp: kick.amp, hangtime });
    }
    return out;
  }

  async function detectKicks(file) {
    const audio = await decodeFromFile(file);
    const { env, hopSec } = computeRMSEnvelope(audio);
    const peaks = findPeaks(env, hopSec);
    return pairKicksWithLandings(peaks);
  }

  return { detectKicks };
})();
