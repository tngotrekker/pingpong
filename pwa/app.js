'use strict';

// ── Storage ──────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'pingpong_matches';

function loadMatches() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function saveMatches(matches) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(matches));
}

// ── State ─────────────────────────────────────────────────────────────────────
let matches = loadMatches();
let winRateChart = null;
let cumulativeChart = null;

// Log form state
let formState = {
  winner: null,
  tonySets: 0,
  ianSets: 0,
  tonyBig: 0,
  ianBig: 0,
  showDetail: false,
  games: []
};

// ── Navigation ────────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('view-' + tab).classList.add('active');
  document.getElementById('tab-' + tab).classList.add('active');
  if (tab === 'stats') renderStats();
  if (tab === 'history') renderHistory();
}

// ── Stats ─────────────────────────────────────────────────────────────────────
function calcStats() {
  const total = matches.length;
  if (total === 0) return null;

  const tonyWins = matches.filter(m => m.winner === 'Tony').length;
  const ianWins = matches.filter(m => m.winner === 'Ian').length;

  // Sets
  const tonySets = matches.reduce((s, m) => s + (m.tonySets || 0), 0);
  const ianSets  = matches.reduce((s, m) => s + (m.ianSets  || 0), 0);

  // Big ones
  const tonyBig = matches.reduce((s, m) => s + (m.tonyBig || 0), 0);
  const ianBig  = matches.reduce((s, m) => s + (m.ianBig  || 0), 0);

  // Avg points per game
  let tonyPts = 0, ianPts = 0, gameCount = 0;
  matches.forEach(m => {
    (m.games || []).forEach(g => {
      tonyPts += g.tonyPts || 0;
      ianPts  += g.ianPts  || 0;
      gameCount++;
    });
  });

  // Streak
  function streak(player) {
    let s = 0;
    for (let i = matches.length - 1; i >= 0; i--) {
      if (matches[i].winner === player) s++;
      else break;
    }
    return s;
  }

  // Trend data
  const trendData = [];
  let tTot = 0, iTot = 0;
  matches.forEach((m, i) => {
    if (m.winner === 'Tony') tTot++; else iTot++;
    trendData.push({
      label: `M${i + 1}`,
      tonyWinRate: Math.round((tTot / (i + 1)) * 100),
      ianWinRate:  Math.round((iTot / (i + 1)) * 100),
      tonyCumWins: tTot,
      ianCumWins:  iTot
    });
  });

  return {
    total, tonyWins, ianWins,
    tonyWinPct: total ? Math.round((tonyWins / total) * 100) : 0,
    ianWinPct:  total ? Math.round((ianWins  / total) * 100) : 0,
    tonySets, ianSets, tonyBig, ianBig,
    tonyStreak: streak('Tony'), ianStreak: streak('Ian'),
    tonyPpg: gameCount ? (tonyPts / gameCount).toFixed(1) : '—',
    ianPpg:  gameCount ? (ianPts  / gameCount).toFixed(1) : '—',
    trendData
  };
}

function renderStats() {
  const s = calcStats();

  if (!s) {
    ['tony-wins','ian-wins','tony-pct','ian-pct',
     'tony-wr','tony-streak','tony-sets','tony-big','tony-ppg',
     'ian-wr','ian-streak','ian-sets','ian-big','ian-ppg'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '—';
    });
    document.getElementById('recent-list').innerHTML = '<div class="no-data">No matches yet. Log your first match!</div>';
    renderCharts(null);
    return;
  }

  // H2H
  document.getElementById('tony-wins').textContent = s.tonyWins;
  document.getElementById('ian-wins').textContent  = s.ianWins;
  document.getElementById('tony-pct').textContent  = s.tonyWinPct + '%';
  document.getElementById('ian-pct').textContent   = s.ianWinPct  + '%';
  document.getElementById('tony-bar').style.width  = s.tonyWinPct + '%';
  document.getElementById('ian-bar').style.width   = s.ianWinPct  + '%';

  // Leader highlight
  document.getElementById('h2h-tony').classList.toggle('leader', s.tonyWins > s.ianWins);
  document.getElementById('h2h-ian').classList.toggle('leader',  s.ianWins  > s.tonyWins);

  // Player cards
  document.getElementById('tony-wr').textContent     = s.tonyWinPct + '%';
  document.getElementById('tony-streak').textContent = s.tonyStreak > 0 ? `🔥 ${s.tonyStreak}` : '—';
  document.getElementById('tony-sets').textContent   = s.tonySets;
  document.getElementById('tony-big').textContent    = s.tonyBig;
  document.getElementById('tony-ppg').textContent    = s.tonyPpg;

  document.getElementById('ian-wr').textContent      = s.ianWinPct + '%';
  document.getElementById('ian-streak').textContent  = s.ianStreak > 0 ? `🔥 ${s.ianStreak}` : '—';
  document.getElementById('ian-sets').textContent    = s.ianSets;
  document.getElementById('ian-big').textContent     = s.ianBig;
  document.getElementById('ian-ppg').textContent     = s.ianPpg;

  // Recent matches (last 5)
  const recent = [...matches].reverse().slice(0, 5);
  document.getElementById('recent-list').innerHTML = recent.map(m => `
    <div class="match-item">
      <span class="winner-badge ${m.winner === 'Tony' ? 'tony' : 'ian'}">${m.winner}</span>
      <div class="match-info">
        <div class="match-sets">Tony ${m.tonySets}–${m.ianSets} Ian</div>
        <div class="match-date">${formatDate(m.timestamp)}</div>
      </div>
    </div>
  `).join('');

  renderCharts(s.trendData);
}

function renderCharts(trendData) {
  const chartDefaults = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
    scales: {
      x: { ticks: { color: '#64748b', font: { size: 10 }, maxTicksLimit: 8 }, grid: { color: '#1e293b' } },
      y: { ticks: { color: '#64748b', font: { size: 10 } }, grid: { color: '#1e293b' } }
    }
  };

  // Win Rate chart
  const wrCtx = document.getElementById('winRateChart').getContext('2d');
  if (winRateChart) winRateChart.destroy();
  if (trendData && trendData.length > 1) {
    winRateChart = new Chart(wrCtx, {
      type: 'line',
      data: {
        labels: trendData.map(d => d.label),
        datasets: [
          { label: 'Tony', data: trendData.map(d => d.tonyWinRate), borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,.1)', tension: .3, fill: true, pointRadius: 2 },
          { label: 'Ian',  data: trendData.map(d => d.ianWinRate),  borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,.1)', tension: .3, fill: true, pointRadius: 2 }
        ]
      },
      options: { ...chartDefaults, scales: { ...chartDefaults.scales, y: { ...chartDefaults.scales.y, min: 0, max: 100, ticks: { ...chartDefaults.scales.y.ticks, callback: v => v + '%' } } } }
    });
  } else {
    wrCtx.canvas.parentElement.innerHTML = '<div class="no-data">Log 2+ matches to see trends</div>';
  }

  // Cumulative chart
  const cumCtx = document.getElementById('cumulativeChart').getContext('2d');
  if (cumulativeChart) cumulativeChart.destroy();
  if (trendData && trendData.length > 0) {
    cumulativeChart = new Chart(cumCtx, {
      type: 'line',
      data: {
        labels: trendData.map(d => d.label),
        datasets: [
          { label: 'Tony', data: trendData.map(d => d.tonyCumWins), borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,.05)', tension: .3, fill: true, pointRadius: 2 },
          { label: 'Ian',  data: trendData.map(d => d.ianCumWins),  borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,.05)', tension: .3, fill: true, pointRadius: 2 }
        ]
      },
      options: { ...chartDefaults, scales: { ...chartDefaults.scales, y: { ...chartDefaults.scales.y, min: 0, ticks: { ...chartDefaults.scales.y.ticks, stepSize: 1 } } } }
    });
  } else {
    cumCtx.canvas.parentElement.innerHTML = '<div class="no-data">No matches yet</div>';
  }
}

// ── Log Match Form ────────────────────────────────────────────────────────────
function selectWinner(player) {
  formState.winner = player;
  document.getElementById('winner-tony').className = 'toggle-btn' + (player === 'Tony' ? ' selected-tony' : '');
  document.getElementById('winner-ian').className  = 'toggle-btn' + (player === 'Ian'  ? ' selected-ian'  : '');
}

function adjustSets(player, delta) {
  if (player === 'tony') {
    formState.tonySets = Math.max(0, formState.tonySets + delta);
    document.getElementById('tony-sets-val').textContent = formState.tonySets;
  } else {
    formState.ianSets = Math.max(0, formState.ianSets + delta);
    document.getElementById('ian-sets-val').textContent = formState.ianSets;
  }
}

function adjustBig(player, delta) {
  if (player === 'tony') {
    formState.tonyBig = Math.max(0, formState.tonyBig + delta);
    document.getElementById('tony-big-val').textContent = formState.tonyBig;
  } else {
    formState.ianBig = Math.max(0, formState.ianBig + delta);
    document.getElementById('ian-big-val').textContent = formState.ianBig;
  }
}

function toggleDetail() {
  formState.showDetail = !formState.showDetail;
  document.getElementById('detail-switch').classList.toggle('on', formState.showDetail);
  const panel = document.getElementById('game-details');
  panel.style.display = formState.showDetail ? 'block' : 'none';
  if (formState.showDetail && formState.games.length === 0) addGame();
}

function addGame() {
  formState.games.push({ tonyPts: 11, ianPts: 9 });
  renderGames();
}

function removeGame(i) {
  formState.games.splice(i, 1);
  renderGames();
}

function renderGames() {
  document.getElementById('games-list').innerHTML = formState.games.map((g, i) => `
    <div class="game-detail-card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
        <div class="game-detail-title">Game ${i + 1}</div>
        <button onclick="removeGame(${i})" style="background:none;border:none;color:#64748b;cursor:pointer;font-size:18px">✕</button>
      </div>
      <div class="points-row">
        <div class="points-input">
          <div style="font-size:11px;color:#94a3b8;margin-bottom:4px">Tony</div>
          <input type="number" min="0" max="99" value="${g.tonyPts}"
            oninput="formState.games[${i}].tonyPts=+this.value">
        </div>
        <div class="points-vs">vs</div>
        <div class="points-input">
          <div style="font-size:11px;color:#94a3b8;margin-bottom:4px">Ian</div>
          <input type="number" min="0" max="99" value="${g.ianPts}"
            oninput="formState.games[${i}].ianPts=+this.value">
        </div>
      </div>
    </div>
  `).join('');
}

function resetForm() {
  formState = { winner: null, tonySets: 0, ianSets: 0, tonyBig: 0, ianBig: 0, showDetail: false, games: [] };
  document.getElementById('winner-tony').className = 'toggle-btn';
  document.getElementById('winner-ian').className  = 'toggle-btn';
  document.getElementById('tony-sets-val').textContent = '0';
  document.getElementById('ian-sets-val').textContent  = '0';
  document.getElementById('tony-big-val').textContent  = '0';
  document.getElementById('ian-big-val').textContent   = '0';
  document.getElementById('detail-switch').classList.remove('on');
  document.getElementById('game-details').style.display = 'none';
  document.getElementById('games-list').innerHTML = '';
}

function saveMatch() {
  if (!formState.winner) { showToast('Pick a winner first', true); return; }
  if (formState.tonySets === 0 && formState.ianSets === 0) { showToast('Enter at least one set', true); return; }

  const match = {
    id: Date.now().toString(),
    timestamp: new Date().toISOString(),
    winner: formState.winner,
    tonySets: formState.tonySets,
    ianSets:  formState.ianSets,
    tonyBig:  formState.tonyBig,
    ianBig:   formState.ianBig,
    games:    formState.showDetail ? [...formState.games] : []
  };

  matches.push(match);
  saveMatches(matches);
  resetForm();
  showToast('Match saved!');
  switchTab('stats');
}

// ── History ───────────────────────────────────────────────────────────────────
function renderHistory() {
  const list = document.getElementById('history-list');
  if (matches.length === 0) {
    list.innerHTML = '<div class="empty-state"><div class="emoji">🏓</div><p>No matches yet.<br>Log your first match!</p></div>';
    return;
  }

  const sorted = [...matches].reverse();
  list.innerHTML = sorted.map((m, i) => {
    const realIdx = matches.length - 1 - i;
    const gamesText = m.games && m.games.length
      ? m.games.map(g => `${g.tonyPts}–${g.ianPts}`).join(', ')
      : '';
    return `
      <div class="history-item">
        <span class="winner-badge ${m.winner === 'Tony' ? 'tony' : 'ian'}">${m.winner}</span>
        <div class="history-meta">
          <div class="history-sets">Tony ${m.tonySets}–${m.ianSets} Ian</div>
          <div class="history-date">${formatDate(m.timestamp)}</div>
          ${gamesText ? `<div class="history-games">Games: ${gamesText}</div>` : ''}
        </div>
        <button class="delete-btn" onclick="deleteMatch('${m.id}')" title="Delete">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
          </svg>
        </button>
      </div>
    `;
  }).join('');
}

function deleteMatch(id) {
  if (!confirm('Delete this match?')) return;
  matches = matches.filter(m => m.id !== id);
  saveMatches(matches);
  renderHistory();
  showToast('Match deleted');
}

// ── Sample Data ───────────────────────────────────────────────────────────────
function loadSampleData() {
  if (matches.length > 0 && !confirm('This will add sample matches to your existing data. Continue?')) return;

  const now = Date.now();
  const players = ['Tony', 'Ian'];
  const samples = [];

  for (let i = 0; i < 20; i++) {
    const winner = players[Math.floor(Math.random() * 2)];
    const loser  = winner === 'Tony' ? 'Ian' : 'Tony';
    const winSets  = Math.floor(Math.random() * 2) + 2; // 2 or 3
    const loseSets = Math.floor(Math.random() * winSets);

    const games = [];
    const totalGames = winSets + loseSets;
    for (let g = 0; g < totalGames; g++) {
      const tWins = g < winSets;
      games.push(winner === 'Tony'
        ? { tonyPts: tWins ? 11 : Math.floor(Math.random() * 9) + 5, ianPts: tWins ? Math.floor(Math.random() * 9) + 5 : 11 }
        : { tonyPts: tWins ? Math.floor(Math.random() * 9) + 5 : 11, ianPts: tWins ? 11 : Math.floor(Math.random() * 9) + 5 }
      );
    }

    samples.push({
      id: (now - i * 86400000).toString(),
      timestamp: new Date(now - i * 86400000 - Math.random() * 3600000).toISOString(),
      winner,
      tonySets: winner === 'Tony' ? winSets : loseSets,
      ianSets:  winner === 'Ian'  ? winSets : loseSets,
      tonyBig: Math.floor(Math.random() * 3),
      ianBig:  Math.floor(Math.random() * 3),
      games
    });
  }

  matches = [...matches, ...samples.reverse()];
  saveMatches(matches);
  showToast('20 sample matches loaded!');
  renderStats();
}

// ── Utilities ─────────────────────────────────────────────────────────────────
function formatDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now - d;
  if (diff < 86400000) return 'Today ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diff < 172800000) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

let toastTimer;
function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error' : '') + ' show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); }, 2500);
}

// ── PWA Service Worker ────────────────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// ── Init ──────────────────────────────────────────────────────────────────────
renderStats();
