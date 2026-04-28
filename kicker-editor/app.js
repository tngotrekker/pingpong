(() => {
const State = {
  bio: null,
  sources: new Map(),     // id → { id, file, name, duration, url }
  markers: [],            // [{ id, sourceId, t, distance, hangtime, type, anchorX, anchorY }]
  currentSourceId: null,
  resultBlob: null,
  resultUrl: null
};

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

function uid() { return Math.random().toString(36).slice(2, 9); }

function toast(msg, ms = 2400) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._h);
  toast._h = setTimeout(() => t.classList.remove('show'), ms);
}

function fmtTime(s) {
  if (!isFinite(s)) return '—';
  const m = Math.floor(s / 60);
  const sec = (s - m * 60);
  return `${m}:${sec.toFixed(2).padStart(5, '0')}`;
}

// ── Step navigation ─────────────────────────────────────────────────────────
function goStep(name) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  $$('.step').forEach(b => b.classList.toggle('active', b.dataset.step === name));
  if (name === 'render') refreshRenderSummary();
  if (name === 'kicks') drawTimeline();
}
$$('.step').forEach(b => b.addEventListener('click', () => {
  const target = b.dataset.step;
  if (target === 'kicks' && State.sources.size === 0) { toast('Add at least one video first.'); return; }
  if (target === 'render' && State.markers.length === 0) { toast('Mark at least one kick first.'); return; }
  goStep(target);
}));

// ── Step 1: Bio ─────────────────────────────────────────────────────────────
function loadBioIntoForm() {
  const bio = Storage.loadBio();
  if (!bio) return;
  State.bio = bio;
  for (const [k, v] of Object.entries(bio)) {
    const el = document.querySelector(`#bio-form [name="${k}"]`);
    if (el) el.value = v;
  }
}
$('#bio-form').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const bio = Object.fromEntries(fd.entries());
  Storage.saveBio(bio);
  State.bio = bio;
  toast('Bio saved');
  goStep('ingest');
});
$('#bio-clear').addEventListener('click', () => {
  Storage.clearBio();
  $('#bio-form').reset();
  State.bio = null;
  toast('Cleared');
});
loadBioIntoForm();

// ── Step 2: Ingest ──────────────────────────────────────────────────────────
const dz = $('#drop-zone');
const fileInput = $('#file-input');
dz.addEventListener('click', () => fileInput.click());
dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragging'); });
dz.addEventListener('dragleave', () => dz.classList.remove('dragging'));
dz.addEventListener('drop', e => {
  e.preventDefault();
  dz.classList.remove('dragging');
  if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
});
fileInput.addEventListener('change', e => handleFiles(e.target.files));

async function handleFiles(files) {
  for (const file of files) {
    if (!file.type.startsWith('video/')) { toast(`Skipped (not a video): ${file.name}`); continue; }
    const id = uid();
    const url = URL.createObjectURL(file);
    const duration = await probeDuration(url).catch(() => 0);
    State.sources.set(id, { id, file, name: file.name, duration, url });
  }
  renderSourceList();
}

function probeDuration(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(v.duration);
    v.onerror = () => reject(new Error('Could not read metadata'));
    v.src = url;
  });
}

function renderSourceList() {
  const ul = $('#source-list');
  ul.innerHTML = '';
  for (const s of State.sources.values()) {
    const li = document.createElement('li');
    li.innerHTML = `
      <div>
        <div class="src-name">${escapeHtml(s.name)}</div>
        <div class="src-meta">${fmtTime(s.duration)} · ${(s.file.size / 1024 / 1024).toFixed(1)} MB</div>
      </div>
      <button class="src-remove" data-id="${s.id}">Remove</button>
    `;
    ul.appendChild(li);
  }
  ul.querySelectorAll('.src-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const s = State.sources.get(id);
      if (s) URL.revokeObjectURL(s.url);
      State.sources.delete(id);
      State.markers = State.markers.filter(m => m.sourceId !== id);
      renderSourceList();
      renderMarkersList();
    });
  });
  $('#go-kicks').disabled = State.sources.size === 0;
}

$('#go-kicks').addEventListener('click', () => {
  populateSourcePicker();
  goStep('kicks');
});

// ── Step 3: Kicks ───────────────────────────────────────────────────────────
const player = $('#player');
const sourcePicker = $('#source-picker');
const timelineCanvas = $('#timeline');

function populateSourcePicker() {
  sourcePicker.innerHTML = '';
  for (const s of State.sources.values()) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    sourcePicker.appendChild(opt);
  }
  if (State.sources.size > 0) {
    const first = State.sources.values().next().value;
    setActiveSource(first.id);
  }
}
sourcePicker.addEventListener('change', () => setActiveSource(sourcePicker.value));

function setActiveSource(id) {
  const s = State.sources.get(id);
  if (!s) return;
  State.currentSourceId = id;
  player.src = s.url;
  player.load();
  drawTimeline();
}

player.addEventListener('loadedmetadata', drawTimeline);
player.addEventListener('timeupdate', drawTimeline);

$('#mark-now').addEventListener('click', () => {
  if (!State.currentSourceId) return;
  const t = player.currentTime;
  if (!isFinite(t)) return;
  addMarker({ sourceId: State.currentSourceId, t, distance: '', hangtime: '', type: 'FG' });
  toast(`Marked kick at ${fmtTime(t)}`);
});

$('#auto-detect').addEventListener('click', async () => {
  const id = State.currentSourceId;
  if (!id) return;
  const s = State.sources.get(id);
  toast('Analyzing audio…');
  try {
    const peaks = await AudioDetect.detectKicks(s.file);
    if (!peaks.length) { toast('No clear impacts found — mark them manually.'); return; }
    const existing = State.markers.filter(m => m.sourceId === id).map(m => m.t);
    let added = 0;
    peaks.forEach(p => {
      if (existing.some(et => Math.abs(et - p.t) < 1.0)) return;
      addMarker({
        sourceId: id, t: p.t,
        distance: '',
        hangtime: p.hangtime ? p.hangtime.toFixed(2) : '',
        type: 'FG'
      });
      added++;
    });
    toast(`Added ${added} candidate kick${added === 1 ? '' : 's'}.`);
  } catch (e) {
    console.error(e);
    toast('Audio analysis failed: ' + e.message);
  }
});

function addMarker(m) {
  State.markers.push({ id: uid(), anchorX: null, anchorY: null, ...m });
  renderMarkersList();
  drawTimeline();
}

function removeMarker(id) {
  State.markers = State.markers.filter(m => m.id !== id);
  renderMarkersList();
  drawTimeline();
}

function renderMarkersList() {
  const ul = $('#markers-list');
  ul.innerHTML = '';
  State.markers.forEach((m, idx) => {
    const li = document.createElement('li');
    li.draggable = true;
    li.dataset.id = m.id;
    const sourceName = State.sources.get(m.sourceId)?.name || 'unknown';
    li.innerHTML = `
      <div class="marker-handle" title="Drag to reorder">⋮⋮</div>
      <div class="marker-body">
        <label>Distance (yd)
          <input type="number" min="0" max="120" data-field="distance" value="${m.distance ?? ''}">
        </label>
        <label>Hangtime (s)
          <input type="number" min="0" max="10" step="0.01" data-field="hangtime" value="${m.hangtime ?? ''}">
        </label>
        <label>Type
          <select data-field="type">
            ${['FG', 'KO', 'Punt', 'Practice'].map(t =>
              `<option value="${t}" ${m.type === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </label>
        <div class="row-actions">
          <span>
            <span class="seek-link" data-seek="${m.t}">${fmtTime(m.t)}</span>
            <span class="muted"> · ${escapeHtml(sourceName)}</span>
            ${idx === 0 ? '<span class="muted"> · first clip</span>' : ''}
          </span>
          <button class="delete-marker" data-id="${m.id}">Delete</button>
        </div>
      </div>
    `;
    ul.appendChild(li);
  });
  $('#kick-count').textContent = `(${State.markers.length})`;
  $('#go-render').disabled = State.markers.length === 0;
  wireMarkerInteractions();
}

function wireMarkerInteractions() {
  $('#markers-list').querySelectorAll('input, select').forEach(inp => {
    inp.addEventListener('change', e => {
      const li = e.target.closest('li');
      const m = State.markers.find(x => x.id === li.dataset.id);
      if (!m) return;
      m[e.target.dataset.field] = e.target.value;
    });
  });
  $('#markers-list').querySelectorAll('.delete-marker').forEach(btn => {
    btn.addEventListener('click', () => removeMarker(btn.dataset.id));
  });
  $('#markers-list').querySelectorAll('.seek-link').forEach(el => {
    el.addEventListener('click', () => {
      const li = el.closest('li');
      const m = State.markers.find(x => x.id === li.dataset.id);
      if (!m) return;
      if (State.currentSourceId !== m.sourceId) {
        sourcePicker.value = m.sourceId;
        setActiveSource(m.sourceId);
        player.addEventListener('loadeddata', () => { player.currentTime = m.t; }, { once: true });
      } else {
        player.currentTime = m.t;
      }
    });
  });
  // drag-reorder
  let dragId = null;
  $('#markers-list').querySelectorAll('li').forEach(li => {
    li.addEventListener('dragstart', e => { dragId = li.dataset.id; li.style.opacity = '0.5'; });
    li.addEventListener('dragend', () => { li.style.opacity = '1'; dragId = null; });
    li.addEventListener('dragover', e => e.preventDefault());
    li.addEventListener('drop', e => {
      e.preventDefault();
      if (!dragId || dragId === li.dataset.id) return;
      const fromIdx = State.markers.findIndex(m => m.id === dragId);
      const toIdx = State.markers.findIndex(m => m.id === li.dataset.id);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = State.markers.splice(fromIdx, 1);
      State.markers.splice(toIdx, 0, moved);
      renderMarkersList();
      drawTimeline();
    });
  });
}

$('#auto-sort').addEventListener('click', () => {
  const typeWeight = { FG: 1.0, Punt: 0.8, KO: 0.7, Practice: 0.5 };
  State.markers.sort((a, b) => {
    const sa = (parseFloat(a.distance) || 0) * (typeWeight[a.type] || 0.5)
             + (parseFloat(a.hangtime) || 0) * 6;
    const sb = (parseFloat(b.distance) || 0) * (typeWeight[b.type] || 0.5)
             + (parseFloat(b.hangtime) || 0) * 6;
    return sb - sa;
  });
  renderMarkersList();
  drawTimeline();
  toast('Sorted best-first');
});

$('#go-render').addEventListener('click', () => goStep('render'));

// Timeline canvas
function drawTimeline() {
  const c = timelineCanvas;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const dur = player.duration || 1;
  // base track
  ctx.fillStyle = '#1f2c47';
  ctx.fillRect(0, h / 2 - 3, w, 6);
  // playhead
  if (isFinite(player.currentTime)) {
    const x = (player.currentTime / dur) * w;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 1, 4, 2, h - 8);
  }
  // markers for the active source
  ctx.fillStyle = '#22c55e';
  State.markers.filter(m => m.sourceId === State.currentSourceId).forEach(m => {
    const x = (m.t / dur) * w;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x + 6, 4);
    ctx.lineTo(x, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 1, 4, 2, h - 8);
  });
}
window.addEventListener('resize', drawTimeline);
timelineCanvas.addEventListener('click', e => {
  const dur = player.duration;
  if (!isFinite(dur)) return;
  const rect = timelineCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  player.currentTime = (x / rect.width) * dur;
});

// ── Step 4: Render ──────────────────────────────────────────────────────────
function refreshRenderSummary() {
  const summary = $('#render-summary');
  const c = Pipeline.constants;
  const total = c.INTRO_LEN + State.markers.length * c.CLIP_LEN;
  const cap = Pipeline.maxKicksUnderXLimit();
  const overCap = State.markers.length > cap;
  summary.innerHTML = `
    <div class="stat-tile"><div class="stat-label">Kicks</div><div class="stat-val">${State.markers.length}</div></div>
    <div class="stat-tile"><div class="stat-label">Length</div><div class="stat-val">${total.toFixed(1)}s</div></div>
    <div class="stat-tile"><div class="stat-label">X limit</div><div class="stat-val ${overCap ? 'warn' : ''}">${c.X_FREE_MAX_SEC}s · ${cap} kicks</div></div>
    <div class="stat-tile"><div class="stat-label">Resolution</div><div class="stat-val">1920×1080</div></div>
    <div class="stat-tile"><div class="stat-label">Codec</div><div class="stat-val">H.264 / AAC</div></div>
  `;
  $('#render-btn').disabled = overCap || State.markers.length === 0;
  if (overCap) toast(`Too many kicks — keep it under ${cap} for X free tier.`, 4000);
}

let renderRunning = false;
$('#render-btn').addEventListener('click', async () => {
  if (renderRunning) return;
  if (!State.bio) { toast('Save the bio first.'); goStep('bio'); return; }
  renderRunning = true;
  $('#render-btn').disabled = true;
  $('#render-progress').classList.remove('hidden');
  $('#render-result').classList.add('hidden');
  Pipeline.onProgress = (p, msg) => {
    $('#progress-fill').style.width = (p * 100).toFixed(1) + '%';
    $('#progress-text').textContent = msg || '';
  };
  Pipeline.onLog = msg => { /* console.debug('[ffmpeg]', msg); */ };

  try {
    const { blob, filename } = await Pipeline.render({
      markers: State.markers,
      sources: new Map(Array.from(State.sources.entries()).map(([k, v]) => [k, v.file])),
      bio: State.bio
    });
    State.resultBlob = blob;
    if (State.resultUrl) URL.revokeObjectURL(State.resultUrl);
    State.resultUrl = URL.createObjectURL(blob);

    $('#result-video').src = State.resultUrl;
    const link = $('#download-link');
    link.href = State.resultUrl;
    link.download = filename;
    $('#result-meta').textContent =
      `${filename}  ·  ${(blob.size / 1024 / 1024).toFixed(1)} MB  ·  ${(Pipeline.constants.INTRO_LEN + State.markers.length * Pipeline.constants.CLIP_LEN).toFixed(1)}s`;
    $('#render-progress').classList.add('hidden');
    $('#render-result').classList.remove('hidden');
    toast('Render complete');
  } catch (e) {
    console.error(e);
    $('#progress-text').textContent = 'Error: ' + e.message;
    toast('Render failed: ' + e.message, 4000);
  } finally {
    renderRunning = false;
    $('#render-btn').disabled = false;
  }
});

$('#cancel-render').addEventListener('click', () => {
  Pipeline.cancel();
  $('#render-progress').classList.add('hidden');
  toast('Cancelled');
});

// Anchor (kicker arrow on first clip) ----------------------------------------
$('#kicker-anchor-btn').addEventListener('click', async () => {
  if (!State.markers.length) { toast('Mark a kick first.'); return; }
  const m = State.markers[0];
  const s = State.sources.get(m.sourceId);
  if (!s) return;
  const v = document.createElement('video');
  v.src = s.url;
  v.muted = true;
  v.playsInline = true;
  await new Promise(res => v.addEventListener('loadeddata', res, { once: true }));
  v.currentTime = Math.max(0, m.t - Pipeline.constants.PRE_ROLL);
  await new Promise(res => v.addEventListener('seeked', res, { once: true }));
  const cv = $('#anchor-canvas');
  cv.width = v.videoWidth;
  cv.height = v.videoHeight;
  cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
  $('#anchor-modal').classList.remove('hidden');

  let anchorXY = (m.anchorX != null) ? { x: m.anchorX, y: m.anchorY } : null;
  function redraw() {
    const ctx = cv.getContext('2d');
    ctx.drawImage(v, 0, 0, cv.width, cv.height);
    if (anchorXY) {
      const px = anchorXY.x * cv.width;
      const py = anchorXY.y * cv.height;
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(px, py, 26, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 80); ctx.stroke();
    }
  }
  redraw();
  cv.onclick = e => {
    const rect = cv.getBoundingClientRect();
    anchorXY = {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height
    };
    redraw();
  };
  $('#anchor-clear').onclick = () => { anchorXY = null; redraw(); };
  $('#anchor-cancel').onclick = () => $('#anchor-modal').classList.add('hidden');
  $('#anchor-save').onclick = () => {
    if (anchorXY) { m.anchorX = anchorXY.x; m.anchorY = anchorXY.y; }
    else { m.anchorX = null; m.anchorY = null; }
    $('#anchor-modal').classList.add('hidden');
    toast(anchorXY ? 'Kicker arrow saved' : 'Kicker arrow cleared');
  };
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
})();
