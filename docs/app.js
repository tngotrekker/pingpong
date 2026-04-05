'use strict';

// ── Storage ──────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'pingpong_v2';

function loadGames() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}
function saveGames(g) { localStorage.setItem(STORAGE_KEY, JSON.stringify(g)); }

// ── State ─────────────────────────────────────────────────────────────────────
let games = loadGames();
let winRateChart   = null;
let cumulativeChart = null;

// ── Navigation ────────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('view-' + tab).classList.add('active');
  document.getElementById('tab-' + tab).classList.add('active');
  if (tab === 'stats')   renderStats();
  if (tab === 'history') renderHistory();
  if (tab === 'log') {
    updateRaceDisplay();
    if (document.getElementById('log-games-list').children.length === 0) addLogGame();
    updateLogTallies();
  }
}

// ── Core Engine ───────────────────────────────────────────────────────────────
// Walks all games in order; sets complete at 4 game wins, big ones at 11 set wins.
function processGames(gameList) {
  let tonyGW = 0, ianGW = 0;   // game wins in current incomplete set
  let tonySW = 0, ianSW = 0;   // set wins in current incomplete big one
  let tonyBO = 0, ianBO = 0;   // total big ones won
  let tonyTotalGames = 0, ianTotalGames = 0;
  let tonyTotalPts   = 0, ianTotalPts   = 0;
  const setHistory = [];
  const bigHistory = [];

  gameList.forEach((g, idx) => {
    tonyTotalPts += (g.tonyPts || 0);
    ianTotalPts  += (g.ianPts  || 0);
    if (g.tonyPts > g.ianPts) { tonyGW++; tonyTotalGames++; }
    else                       { ianGW++;  ianTotalGames++;  }

    if (tonyGW >= 4 || ianGW >= 4) {
      const tonyWinsSet = tonyGW > ianGW;
      if (tonyWinsSet) tonySW++; else ianSW++;
      setHistory.push({
        gameIdx: idx, timestamp: g.timestamp,
        tonyWon: tonyWinsSet, tonyGW, ianGW, tonySW, ianSW, tonyBO, ianBO
      });
      tonyGW = 0; ianGW = 0;

      if (tonySW >= 11 || ianSW >= 11) {
        const tonyWinsBig = tonySW > ianSW;
        if (tonyWinsBig) tonyBO++; else ianBO++;
        bigHistory.push({
          gameIdx: idx, timestamp: g.timestamp,
          tonyWon: tonyWinsBig, tonyBO, ianBO
        });
        tonySW = 0; ianSW = 0;
      }
    }
  });

  return {
    tonyGW, ianGW, tonySW, ianSW, tonyBO, ianBO,
    tonyTotalGames, ianTotalGames, tonyTotalPts, ianTotalPts,
    setHistory, bigHistory
  };
}

// ── Stats ─────────────────────────────────────────────────────────────────────
function calcStats() {
  if (games.length === 0) return null;
  const s = processGames(games);
  const tonySetWins = s.setHistory.filter(h =>  h.tonyWon).length;
  const ianSetWins  = s.setHistory.filter(h => !h.tonyWon).length;
  function pct(a, b) { return (a + b) ? Math.round((a / (a + b)) * 100) : 0; }

  let tonyStreak = 0, ianStreak = 0;
  for (let i = s.setHistory.length - 1; i >= 0; i--) {
    if (s.setHistory[i].tonyWon) tonyStreak++; else break;
  }
  for (let i = s.setHistory.length - 1; i >= 0; i--) {
    if (!s.setHistory[i].tonyWon) ianStreak++; else break;
  }

  let tTot = 0, iTot = 0;
  const trendData = s.setHistory.map((h, i) => {
    if (h.tonyWon) tTot++; else iTot++;
    return {
      label: `S${i + 1}`,
      tonyWinRate: Math.round((tTot / (i + 1)) * 100),
      ianWinRate:  Math.round((iTot / (i + 1)) * 100),
      tonyCumWins: tTot, ianCumWins: iTot
    };
  });

  const gameCount = s.tonyTotalGames + s.ianTotalGames;
  return {
    total: games.length, totalSets: s.setHistory.length,
    tonyWins: tonySetWins, ianWins: ianSetWins,
    tonyPtsWinPct:   pct(s.tonyTotalPts,   s.ianTotalPts),
    ianPtsWinPct:    pct(s.ianTotalPts,    s.tonyTotalPts),
    tonyGamesWinPct: pct(s.tonyTotalGames, s.ianTotalGames),
    ianGamesWinPct:  pct(s.ianTotalGames,  s.tonyTotalGames),
    tonySetsWinPct:  pct(tonySetWins,      ianSetWins),
    ianSetsWinPct:   pct(ianSetWins,       tonySetWins),
    tonyBigWinPct:   pct(s.tonyBO,         s.ianBO),
    ianBigWinPct:    pct(s.ianBO,          s.tonyBO),
    tonyPts: s.tonyTotalPts,   ianPts: s.ianTotalPts,
    tonyGamesWon: s.tonyTotalGames, ianGamesWon: s.ianTotalGames,
    tonyBig: s.tonyBO, ianBig: s.ianBO, totalBig: s.tonyBO + s.ianBO,
    tonyRace: s.tonySW, ianRace: s.ianSW,
    tonyGameRace: s.tonyGW, ianGameRace: s.ianGW,
    tonyStreak, ianStreak,
    tonyPpg: gameCount ? (s.tonyTotalPts / gameCount).toFixed(1) : '—',
    ianPpg:  gameCount ? (s.ianTotalPts  / gameCount).toFixed(1) : '—',
    trendData, setHistory: s.setHistory
  };
}

function renderStats() {
  const s = calcStats();
  if (!s) {
    ['tony-wins','ian-wins','tony-pct','ian-pct',
     'tony-wr','tony-streak','tony-sets','tony-big','tony-ppg',
     'ian-wr','ian-streak','ian-sets','ian-big','ian-ppg'].forEach(id => {
      const el = document.getElementById(id); if (el) el.textContent = '—';
    });
    document.getElementById('recent-list').innerHTML = '<div class="no-data">No games yet. Log your first session!</div>';
    const bd = document.getElementById('winrates-breakdown');
    if (bd) bd.innerHTML = '';
    renderCharts(null);
    return;
  }

  // H2H header
  document.getElementById('tony-wins').textContent = s.tonyWins;
  document.getElementById('ian-wins').textContent  = s.ianWins;
  document.getElementById('tony-pct').textContent  = s.tonySetsWinPct + '%';
  document.getElementById('ian-pct').textContent   = s.ianSetsWinPct  + '%';
  document.getElementById('tony-bar').style.width  = s.tonySetsWinPct + '%';
  document.getElementById('ian-bar').style.width   = s.ianSetsWinPct  + '%';
  document.getElementById('h2h-tony').classList.toggle('leader', s.tonyWins > s.ianWins);
  document.getElementById('h2h-ian').classList.toggle('leader',  s.ianWins  > s.tonyWins);

  // Win rates by level
  const bd = document.getElementById('winrates-breakdown');
  if (bd) {
    bd.innerHTML = [
      { label: 'Points',   tonyPct: s.tonyPtsWinPct,   ianPct: s.ianPtsWinPct,
        tonyVal: `${s.tonyPts} pts`,      ianVal: `${s.ianPts} pts` },
      { label: 'Games',    tonyPct: s.tonyGamesWinPct,  ianPct: s.ianGamesWinPct,
        tonyVal: `${s.tonyGamesWon} won`, ianVal: `${s.ianGamesWon} won` },
      { label: 'Sets',     tonyPct: s.tonySetsWinPct,   ianPct: s.ianSetsWinPct,
        tonyVal: `${s.tonyWins} won`,     ianVal: `${s.ianWins} won` },
      { label: 'Big Ones', tonyPct: s.tonyBigWinPct,    ianPct: s.ianBigWinPct,
        tonyVal: `${s.tonyBig} won`,      ianVal: `${s.ianBig} won` }
    ].map(row => `
      <div class="wr-row">
        <div class="wr-label">${row.label}</div>
        <div class="wr-body">
          <div class="wr-nums">
            <span class="wr-tony">${row.tonyVal} · <strong>${row.tonyPct}%</strong></span>
            <span class="wr-ian"><strong>${row.ianPct}%</strong> · ${row.ianVal}</span>
          </div>
          <div class="wr-bar">
            <div class="wr-fill-tony" style="width:${row.tonyPct}%"></div>
            <div class="wr-fill-ian"  style="width:${row.ianPct}%"></div>
          </div>
        </div>
      </div>`).join('');
  }

  // Player stat cards
  document.getElementById('tony-wr').textContent     = s.tonySetsWinPct + '%';
  document.getElementById('tony-streak').textContent = s.tonyStreak > 0 ? `🔥 ${s.tonyStreak}` : '—';
  document.getElementById('tony-sets').textContent   = s.tonyWins;
  document.getElementById('tony-big').textContent    = `${s.tonyBig} (${s.tonyRace}/11)`;
  document.getElementById('tony-ppg').textContent    = s.tonyPpg;
  document.getElementById('ian-wr').textContent      = s.ianSetsWinPct  + '%';
  document.getElementById('ian-streak').textContent  = s.ianStreak > 0 ? `🔥 ${s.ianStreak}` : '—';
  document.getElementById('ian-sets').textContent    = s.ianWins;
  document.getElementById('ian-big').textContent     = `${s.ianBig} (${s.ianRace}/11)`;
  document.getElementById('ian-ppg').textContent     = s.ianPpg;

  // Recent sets
  const recent = [...s.setHistory].reverse().slice(0, 5);
  document.getElementById('recent-list').innerHTML = recent.length
    ? recent.map(h => `
        <div class="match-item">
          <span class="winner-badge ${h.tonyWon ? 'tony' : 'ian'}">${h.tonyWon ? 'Tony' : 'Ian'}</span>
          <div class="match-info">
            <div class="match-sets">Tony ${h.tonyGW}–${h.ianGW} Ian</div>
            <div class="match-date">${formatDate(h.timestamp)}</div>
          </div>
        </div>`).join('')
    : '<div class="no-data">No sets completed yet.</div>';

  renderCharts(s.trendData);
}

function renderCharts(trendData) {
  const chartDefaults = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
    scales: {
      x: { ticks: { color: '#64748b', font: { size: 10 }, maxTicksLimit: 8 }, grid: { color: '#1e293b' } },
      y: { ticks: { color: '#64748b', font: { size: 10 } }, grid: { color: '#1e293b' } }
    }
  };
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
    wrCtx.canvas.parentElement.innerHTML = '<div class="no-data">Log 2+ sets to see trends</div>';
  }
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
    cumCtx.canvas.parentElement.innerHTML = '<div class="no-data">No sets yet</div>';
  }
}

// ── Log Games Form ────────────────────────────────────────────────────────────
function gameWinner(tonyPts, ianPts) {
  if (isNaN(tonyPts) || isNaN(ianPts)) return null;
  const hi = Math.max(tonyPts, ianPts), lo = Math.min(tonyPts, ianPts);
  if (hi >= 11 && hi - lo >= 2) return tonyPts > ianPts ? 'Tony' : 'Ian';
  return null;
}

function updateRaceDisplay() {
  const st = processGames(games);
  document.getElementById('race-tony-count').textContent = st.tonySW;
  document.getElementById('race-ian-count').textContent  = st.ianSW;
  document.getElementById('race-tony-side').classList.toggle('leader', st.tonySW > st.ianSW);
  document.getElementById('race-ian-side').classList.toggle('leader',  st.ianSW  > st.tonySW);
}

function addLogGame() {
  const list = document.getElementById('log-games-list');
  const row  = document.createElement('div');
  row.className = 'game-score-row';
  row.innerHTML = `
    <input class="score-input tony-input" type="number" min="0" max="99" placeholder="—"
      inputmode="numeric" oninput="updateLogTallies()">
    <span class="score-vs">–</span>
    <input class="score-input ian-input"  type="number" min="0" max="99" placeholder="—"
      inputmode="numeric" oninput="updateLogTallies()">
    <button class="remove-game-btn" onclick="removeLogGame(this)">✕</button>`;
  list.appendChild(row);
  updateLogTallies();
  row.querySelector('.tony-input').focus();
}

function removeLogGame(btn) {
  btn.closest('.game-score-row').remove();
  updateLogTallies();
}

function updateLogTallies() {
  const rows = document.querySelectorAll('.game-score-row');
  const newGames = [];

  rows.forEach(row => {
    const t = parseInt(row.querySelector('.tony-input').value);
    const i = parseInt(row.querySelector('.ian-input').value);
    const tEl = row.querySelector('.tony-input');
    const iEl = row.querySelector('.ian-input');
    const w = gameWinner(t, i);
    tEl.classList.toggle('winner-tony', w === 'Tony');
    tEl.classList.toggle('winner-ian',  w === 'Ian');
    iEl.classList.toggle('winner-tony', w === 'Tony');
    iEl.classList.toggle('winner-ian',  w === 'Ian');
    if (w) newGames.push({ id: 'tmp', timestamp: new Date().toISOString(), tonyPts: t, ianPts: i });
  });

  const base     = processGames(games);
  const combined = processGames([...games, ...newGames]);

  // Show running game count in current set (includes carryover from previous sessions)
  document.getElementById('tally-tony-count').textContent = combined.tonyGW;
  document.getElementById('tally-ian-count').textContent  = combined.ianGW;
  document.getElementById('tally-tony-side').classList.toggle('leader', combined.tonyGW > combined.ianGW);
  document.getElementById('tally-ian-side').classList.toggle('leader',  combined.ianGW  > combined.tonyGW);

  const newSets    = combined.setHistory.length - base.setHistory.length;
  const newBigOnes = combined.bigHistory.length - base.bigHistory.length;
  const banner = document.getElementById('set-winner-banner');
  const btn    = document.getElementById('save-set-btn');

  if (newGames.length > 0) {
    if (newBigOnes > 0) {
      const h = combined.bigHistory[combined.bigHistory.length - 1];
      banner.textContent  = `🏆 ${h.tonyWon ? 'Tony' : 'Ian'} wins a Big One!`;
      banner.className    = `set-winner-banner ${h.tonyWon ? 'tony' : 'ian'}`;
      banner.style.display = 'block';
    } else if (newSets > 0) {
      const h = combined.setHistory[combined.setHistory.length - 1];
      banner.textContent  = `${h.tonyWon ? 'Tony' : 'Ian'} wins the set! Race: ${combined.tonySW}–${combined.ianSW}`;
      banner.className    = `set-winner-banner ${h.tonyWon ? 'tony' : 'ian'}`;
      banner.style.display = 'block';
    } else {
      banner.style.display = 'none';
    }
    btn.disabled = false;
  } else {
    banner.style.display = 'none';
    btn.disabled = true;
  }
}

function resetLogForm() {
  document.getElementById('log-games-list').innerHTML = '';
  document.getElementById('set-winner-banner').style.display = 'none';
  document.getElementById('save-set-btn').disabled = true;
}

function saveSession() {
  const rows = document.querySelectorAll('.game-score-row');
  const newGames = [];
  const ts = new Date().toISOString();

  rows.forEach((row, i) => {
    const t = parseInt(row.querySelector('.tony-input').value);
    const ia = parseInt(row.querySelector('.ian-input').value);
    if (gameWinner(t, ia)) {
      newGames.push({ id: String(Date.now() + i), timestamp: ts, tonyPts: t, ianPts: ia });
    }
  });

  if (newGames.length === 0) { showToast('No valid games to save', true); return; }

  const prevLen   = games.length;
  games = [...games, ...newGames];
  saveGames(games);

  const prev     = processGames(games.slice(0, prevLen));
  const combined = processGames(games);
  const newSets    = combined.setHistory.length - prev.setHistory.length;
  const newBigOnes = combined.bigHistory.length - prev.bigHistory.length;

  let msg = `${newGames.length} game${newGames.length > 1 ? 's' : ''} saved!`;
  if (newBigOnes > 0) {
    const h = combined.bigHistory[combined.bigHistory.length - 1];
    msg += ` 🏆 ${h.tonyWon ? 'Tony' : 'Ian'} wins a Big One!`;
  } else if (newSets > 0) {
    const h = combined.setHistory[combined.setHistory.length - 1];
    msg += ` ${h.tonyWon ? 'Tony' : 'Ian'} wins the set!`;
  }

  resetLogForm();
  showToast(msg);
  switchTab('stats');
}

// ── History ───────────────────────────────────────────────────────────────────
function renderHistory() {
  const list = document.getElementById('history-list');
  if (games.length === 0) {
    list.innerHTML = '<div class="empty-state"><div class="emoji">🏓</div><p>No games yet.<br>Log your first session!</p></div>';
    return;
  }

  const st = processGames(games);
  const setByIdx = {};
  const bigByIdx = {};
  st.setHistory.forEach(h => { setByIdx[h.gameIdx] = h; });
  st.bigHistory.forEach(h => { bigByIdx[h.gameIdx] = h; });

  // Group by calendar date
  const byDate = new Map();
  games.forEach((g, idx) => {
    const day = g.timestamp.split('T')[0];
    if (!byDate.has(day)) byDate.set(day, []);
    byDate.get(day).push({ g, idx });
  });

  const SVG_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>`;

  const entries = [...byDate.entries()].reverse();
  list.innerHTML = entries.map(([day, dayGames]) => {
    const gamesHtml = dayGames.map(({ g, idx }) => {
      const tonyWon = g.tonyPts > g.ianPts;
      const setInfo = setByIdx[idx];
      const bigInfo = bigByIdx[idx];
      let badge = '';
      if (bigInfo) {
        badge = `<span class="event-badge big-one">🏆 ${bigInfo.tonyWon ? 'Tony' : 'Ian'} wins Big One #${bigInfo.tonyBO + bigInfo.ianBO}</span>`;
      } else if (setInfo) {
        badge = `<span class="event-badge set-complete">${setInfo.tonyWon ? 'Tony' : 'Ian'} wins set (${setInfo.tonyGW}–${setInfo.ianGW})</span>`;
      }
      return `
        <div class="game-history-row">
          <span class="game-pts ${tonyWon ? 'tony' : 'ian'}">Tony ${g.tonyPts}–${g.ianPts} Ian</span>
          ${badge}
          <button class="delete-btn" onclick="deleteGame('${g.id}')" title="Delete">${SVG_TRASH}</button>
        </div>`;
    }).join('');

    const [y, m, d] = day.split('-');
    const dateLabel = new Date(+y, +m - 1, +d)
      .toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    const n = dayGames.length;

    return `
      <div class="history-day card">
        <div class="history-day-header">
          <span class="history-day-date">${dateLabel}</span>
          <span class="history-day-count">${n} game${n > 1 ? 's' : ''}</span>
        </div>
        ${gamesHtml}
      </div>`;
  }).join('');
}

function deleteGame(id) {
  if (!confirm('Delete this game?')) return;
  games = games.filter(g => g.id !== id);
  saveGames(games);
  renderHistory();
  showToast('Game deleted');
}

// ── Historical Game Data (216 individual games from CSV) ──────────────────────
const REAL_GAME_DATA = [
  {"id":"1763934332000","timestamp":"2025-11-23T13:45:32","tonyPts":5,"ianPts":11},
  {"id":"1763934557000","timestamp":"2025-11-23T13:49:17","tonyPts":11,"ianPts":9},
  {"id":"1763934785000","timestamp":"2025-11-23T13:53:05","tonyPts":11,"ianPts":5},
  {"id":"1763934993000","timestamp":"2025-11-23T13:56:33","tonyPts":8,"ianPts":11},
  {"id":"1763935183000","timestamp":"2025-11-23T13:59:43","tonyPts":6,"ianPts":11},
  {"id":"1763935468000","timestamp":"2025-11-23T14:04:28","tonyPts":9,"ianPts":11},
  {"id":"1763935709000","timestamp":"2025-11-23T14:08:29","tonyPts":11,"ianPts":8},
  {"id":"1763935876000","timestamp":"2025-11-23T14:11:16","tonyPts":11,"ianPts":5},
  {"id":"1763936274000","timestamp":"2025-11-23T14:17:54","tonyPts":13,"ianPts":15},
  {"id":"1763936527000","timestamp":"2025-11-23T14:22:07","tonyPts":8,"ianPts":11},
  {"id":"1763937129000","timestamp":"2025-11-23T14:32:09","tonyPts":10,"ianPts":12},
  {"id":"1763937396000","timestamp":"2025-11-23T14:36:36","tonyPts":11,"ianPts":7},
  {"id":"1763937562000","timestamp":"2025-11-23T14:39:22","tonyPts":11,"ianPts":5},
  {"id":"1763937844000","timestamp":"2025-11-23T14:44:04","tonyPts":9,"ianPts":11},
  {"id":"1763938051000","timestamp":"2025-11-23T14:47:31","tonyPts":11,"ianPts":7},
  {"id":"1763938485000","timestamp":"2025-11-23T14:54:45","tonyPts":7,"ianPts":11},
  {"id":"1763938681000","timestamp":"2025-11-23T14:58:01","tonyPts":11,"ianPts":8},
  {"id":"1763938875000","timestamp":"2025-11-23T15:01:15","tonyPts":11,"ianPts":5},
  {"id":"1763939074000","timestamp":"2025-11-23T15:04:34","tonyPts":11,"ianPts":3},
  {"id":"1763939369000","timestamp":"2025-11-23T15:09:29","tonyPts":7,"ianPts":11},
  {"id":"1764299576000","timestamp":"2025-11-27T19:12:56","tonyPts":8,"ianPts":11},
  {"id":"1764299592000","timestamp":"2025-11-27T19:13:12","tonyPts":11,"ianPts":6},
  {"id":"1764299602000","timestamp":"2025-11-27T19:13:22","tonyPts":9,"ianPts":11},
  {"id":"1764299611000","timestamp":"2025-11-27T19:13:31","tonyPts":6,"ianPts":11},
  {"id":"1764299628000","timestamp":"2025-11-27T19:13:48","tonyPts":11,"ianPts":8},
  {"id":"1764299636000","timestamp":"2025-11-27T19:13:56","tonyPts":7,"ianPts":11},
  {"id":"1764300704000","timestamp":"2025-11-27T19:31:44","tonyPts":11,"ianPts":6},
  {"id":"1764300713000","timestamp":"2025-11-27T19:31:53","tonyPts":11,"ianPts":7},
  {"id":"1764300735000","timestamp":"2025-11-27T19:32:15","tonyPts":9,"ianPts":11},
  {"id":"1764300742000","timestamp":"2025-11-27T19:32:22","tonyPts":9,"ianPts":11},
  {"id":"1764300750000","timestamp":"2025-11-27T19:32:30","tonyPts":9,"ianPts":11},
  {"id":"1764301420000","timestamp":"2025-11-27T19:43:40","tonyPts":11,"ianPts":9},
  {"id":"1764301434000","timestamp":"2025-11-27T19:43:54","tonyPts":11,"ianPts":8},
  {"id":"1766210827000","timestamp":"2025-12-19T22:07:07","tonyPts":11,"ianPts":7},
  {"id":"1766210844000","timestamp":"2025-12-19T22:07:24","tonyPts":11,"ianPts":5},
  {"id":"1766210856000","timestamp":"2025-12-19T22:07:36","tonyPts":11,"ianPts":8},
  {"id":"1766210866000","timestamp":"2025-12-19T22:07:46","tonyPts":6,"ianPts":11},
  {"id":"1766210872000","timestamp":"2025-12-19T22:07:52","tonyPts":4,"ianPts":11},
  {"id":"1766211362000","timestamp":"2025-12-19T22:16:02","tonyPts":7,"ianPts":11},
  {"id":"1766211625000","timestamp":"2025-12-19T22:20:25","tonyPts":11,"ianPts":9},
  {"id":"1766211892000","timestamp":"2025-12-19T22:24:52","tonyPts":8,"ianPts":11},
  {"id":"1766212085000","timestamp":"2025-12-19T22:28:05","tonyPts":9,"ianPts":11},
  {"id":"1766212571000","timestamp":"2025-12-19T22:36:11","tonyPts":7,"ianPts":11},
  {"id":"1766212740000","timestamp":"2025-12-19T22:39:00","tonyPts":8,"ianPts":11},
  {"id":"1766212946000","timestamp":"2025-12-19T22:42:26","tonyPts":11,"ianPts":9},
  {"id":"1766213131000","timestamp":"2025-12-19T22:45:31","tonyPts":11,"ianPts":7},
  {"id":"1766213485000","timestamp":"2025-12-19T22:51:25","tonyPts":11,"ianPts":7},
  {"id":"1766213922000","timestamp":"2025-12-19T22:58:42","tonyPts":11,"ianPts":8},
  {"id":"1766214060000","timestamp":"2025-12-19T23:01:00","tonyPts":3,"ianPts":11},
  {"id":"1766214284000","timestamp":"2025-12-19T23:04:44","tonyPts":11,"ianPts":8},
  {"id":"1766214642000","timestamp":"2025-12-19T23:10:42","tonyPts":13,"ianPts":11},
  {"id":"1766214796000","timestamp":"2025-12-19T23:13:16","tonyPts":7,"ianPts":11},
  {"id":"1766215019000","timestamp":"2025-12-19T23:16:59","tonyPts":8,"ianPts":11},
  {"id":"1766215286000","timestamp":"2025-12-19T23:21:26","tonyPts":9,"ianPts":11},
  {"id":"1766722335000","timestamp":"2025-12-25T20:12:15","tonyPts":11,"ianPts":7},
  {"id":"1766722502000","timestamp":"2025-12-25T20:15:02","tonyPts":7,"ianPts":11},
  {"id":"1766722695000","timestamp":"2025-12-25T20:18:15","tonyPts":11,"ianPts":8},
  {"id":"1766722846000","timestamp":"2025-12-25T20:20:46","tonyPts":5,"ianPts":11},
  {"id":"1766723012000","timestamp":"2025-12-25T20:23:32","tonyPts":11,"ianPts":6},
  {"id":"1766723231000","timestamp":"2025-12-25T20:27:11","tonyPts":8,"ianPts":11},
  {"id":"1766723590000","timestamp":"2025-12-25T20:33:10","tonyPts":11,"ianPts":8},
  {"id":"1766723985000","timestamp":"2025-12-25T20:39:45","tonyPts":6,"ianPts":11},
  {"id":"1766724151000","timestamp":"2025-12-25T20:42:31","tonyPts":6,"ianPts":11},
  {"id":"1766724339000","timestamp":"2025-12-25T20:45:39","tonyPts":7,"ianPts":11},
  {"id":"1766724758000","timestamp":"2025-12-25T20:52:38","tonyPts":11,"ianPts":9},
  {"id":"1766724925000","timestamp":"2025-12-25T20:55:25","tonyPts":11,"ianPts":5},
  {"id":"1766725115000","timestamp":"2025-12-25T20:58:35","tonyPts":7,"ianPts":11},
  {"id":"1766725259000","timestamp":"2025-12-25T21:00:59","tonyPts":11,"ianPts":3},
  {"id":"1766725666000","timestamp":"2025-12-25T21:07:46","tonyPts":7,"ianPts":11},
  {"id":"1766725913000","timestamp":"2025-12-25T21:11:53","tonyPts":8,"ianPts":11},
  {"id":"1766726083000","timestamp":"2025-12-25T21:14:43","tonyPts":7,"ianPts":11},
  {"id":"1766726542000","timestamp":"2025-12-25T21:22:22","tonyPts":10,"ianPts":12},
  {"id":"1766726805000","timestamp":"2025-12-25T21:26:45","tonyPts":8,"ianPts":11},
  {"id":"1766726981000","timestamp":"2025-12-25T21:29:41","tonyPts":11,"ianPts":9},
  {"id":"1766727205000","timestamp":"2025-12-25T21:33:25","tonyPts":11,"ianPts":9},
  {"id":"1766727370000","timestamp":"2025-12-25T21:36:10","tonyPts":11,"ianPts":5},
  {"id":"1766727754000","timestamp":"2025-12-25T21:42:34","tonyPts":9,"ianPts":11},
  {"id":"1766727964000","timestamp":"2025-12-25T21:46:04","tonyPts":11,"ianPts":6},
  {"id":"1766728139000","timestamp":"2025-12-25T21:48:59","tonyPts":11,"ianPts":6},
  {"id":"1766728399000","timestamp":"2025-12-25T21:53:19","tonyPts":12,"ianPts":10},
  {"id":"1766728548000","timestamp":"2025-12-25T21:55:48","tonyPts":7,"ianPts":11},
  {"id":"1766728698000","timestamp":"2025-12-25T21:58:18","tonyPts":6,"ianPts":11},
  {"id":"1766728912000","timestamp":"2025-12-25T22:01:52","tonyPts":7,"ianPts":11},
  {"id":"1766729729000","timestamp":"2025-12-25T22:15:29","tonyPts":5,"ianPts":11},
  {"id":"1766729904000","timestamp":"2025-12-25T22:18:24","tonyPts":11,"ianPts":8},
  {"id":"1766730079000","timestamp":"2025-12-25T22:21:19","tonyPts":10,"ianPts":12},
  {"id":"1766730271000","timestamp":"2025-12-25T22:24:31","tonyPts":6,"ianPts":11},
  {"id":"1767494470000","timestamp":"2026-01-03T18:41:10","tonyPts":8,"ianPts":11},
  {"id":"1767494634000","timestamp":"2026-01-03T18:43:54","tonyPts":12,"ianPts":10},
  {"id":"1767494815000","timestamp":"2026-01-03T18:46:55","tonyPts":8,"ianPts":11},
  {"id":"1767494996000","timestamp":"2026-01-03T18:49:56","tonyPts":8,"ianPts":11},
  {"id":"1767495658000","timestamp":"2026-01-03T19:00:58","tonyPts":15,"ianPts":17},
  {"id":"1767495852000","timestamp":"2026-01-03T19:04:12","tonyPts":11,"ianPts":9},
  {"id":"1767496106000","timestamp":"2026-01-03T19:08:26","tonyPts":6,"ianPts":11},
  {"id":"1767496279000","timestamp":"2026-01-03T19:11:19","tonyPts":10,"ianPts":12},
  {"id":"1767496577000","timestamp":"2026-01-03T19:16:17","tonyPts":9,"ianPts":11},
  {"id":"1767496732000","timestamp":"2026-01-03T19:18:52","tonyPts":8,"ianPts":11},
  {"id":"1767496855000","timestamp":"2026-01-03T19:20:55","tonyPts":4,"ianPts":11},
  {"id":"1767497036000","timestamp":"2026-01-03T19:23:56","tonyPts":11,"ianPts":9},
  {"id":"1767507272000","timestamp":"2026-01-03T22:14:32","tonyPts":6,"ianPts":11},
  {"id":"1767507412000","timestamp":"2026-01-03T22:16:52","tonyPts":11,"ianPts":4},
  {"id":"1767507584000","timestamp":"2026-01-03T22:19:44","tonyPts":11,"ianPts":7},
  {"id":"1767507683000","timestamp":"2026-01-03T22:21:23","tonyPts":1,"ianPts":11},
  {"id":"1767507847000","timestamp":"2026-01-03T22:24:07","tonyPts":11,"ianPts":8},
  {"id":"1767507950000","timestamp":"2026-01-03T22:25:50","tonyPts":2,"ianPts":11},
  {"id":"1767508128000","timestamp":"2026-01-03T22:28:48","tonyPts":7,"ianPts":11},
  {"id":"1767508480000","timestamp":"2026-01-03T22:34:40","tonyPts":11,"ianPts":9},
  {"id":"1767508653000","timestamp":"2026-01-03T22:37:33","tonyPts":11,"ianPts":6},
  {"id":"1767508865000","timestamp":"2026-01-03T22:41:05","tonyPts":11,"ianPts":8},
  {"id":"1767509043000","timestamp":"2026-01-03T22:44:03","tonyPts":9,"ianPts":11},
  {"id":"1767509215000","timestamp":"2026-01-03T22:46:55","tonyPts":9,"ianPts":11},
  {"id":"1767509425000","timestamp":"2026-01-03T22:50:25","tonyPts":6,"ianPts":11},
  {"id":"1767509599000","timestamp":"2026-01-03T22:53:19","tonyPts":6,"ianPts":11},
  {"id":"1767509890000","timestamp":"2026-01-03T22:58:10","tonyPts":11,"ianPts":8},
  {"id":"1767510051000","timestamp":"2026-01-03T23:00:51","tonyPts":7,"ianPts":11},
  {"id":"1767510191000","timestamp":"2026-01-03T23:03:11","tonyPts":7,"ianPts":11},
  {"id":"1767510454000","timestamp":"2026-01-03T23:07:34","tonyPts":12,"ianPts":14},
  {"id":"1767561117000","timestamp":"2026-01-04T13:11:57","tonyPts":5,"ianPts":11},
  {"id":"1767561237000","timestamp":"2026-01-04T13:13:57","tonyPts":11,"ianPts":6},
  {"id":"1767561390000","timestamp":"2026-01-04T13:16:30","tonyPts":11,"ianPts":5},
  {"id":"1767561600000","timestamp":"2026-01-04T13:20:00","tonyPts":12,"ianPts":10},
  {"id":"1767561997000","timestamp":"2026-01-04T13:26:37","tonyPts":11,"ianPts":9},
  {"id":"1767562136000","timestamp":"2026-01-04T13:28:56","tonyPts":11,"ianPts":6},
  {"id":"1767562283000","timestamp":"2026-01-04T13:31:23","tonyPts":7,"ianPts":11},
  {"id":"1767562555000","timestamp":"2026-01-04T13:35:55","tonyPts":11,"ianPts":6},
  {"id":"1767562719000","timestamp":"2026-01-04T13:38:39","tonyPts":6,"ianPts":11},
  {"id":"1767563143000","timestamp":"2026-01-04T13:45:43","tonyPts":6,"ianPts":11},
  {"id":"1767563366000","timestamp":"2026-01-04T13:49:26","tonyPts":11,"ianPts":9},
  {"id":"1767563572000","timestamp":"2026-01-04T13:52:52","tonyPts":12,"ianPts":10},
  {"id":"1767563732000","timestamp":"2026-01-04T13:55:32","tonyPts":6,"ianPts":11},
  {"id":"1767563911000","timestamp":"2026-01-04T13:58:31","tonyPts":10,"ianPts":12},
  {"id":"1768712513000","timestamp":"2026-01-17T21:01:53","tonyPts":11,"ianPts":9},
  {"id":"1768712520000","timestamp":"2026-01-17T21:02:00","tonyPts":8,"ianPts":11},
  {"id":"1768712743000","timestamp":"2026-01-17T21:05:43","tonyPts":11,"ianPts":9},
  {"id":"1768713344000","timestamp":"2026-01-17T21:15:44","tonyPts":6,"ianPts":11},
  {"id":"1768713350000","timestamp":"2026-01-17T21:15:50","tonyPts":5,"ianPts":11},
  {"id":"1768715702000","timestamp":"2026-01-17T21:55:02","tonyPts":7,"ianPts":11},
  {"id":"1768715712000","timestamp":"2026-01-17T21:55:12","tonyPts":11,"ianPts":8},
  {"id":"1768715720000","timestamp":"2026-01-17T21:55:20","tonyPts":11,"ianPts":9},
  {"id":"1768715727000","timestamp":"2026-01-17T21:55:27","tonyPts":6,"ianPts":11},
  {"id":"1768715733000","timestamp":"2026-01-17T21:55:33","tonyPts":8,"ianPts":11},
  {"id":"1768715768000","timestamp":"2026-01-17T21:56:08","tonyPts":11,"ianPts":6},
  {"id":"1768715774000","timestamp":"2026-01-17T21:56:14","tonyPts":8,"ianPts":11},
  {"id":"1768715779000","timestamp":"2026-01-17T21:56:19","tonyPts":8,"ianPts":11},
  {"id":"1768716327000","timestamp":"2026-01-17T22:05:27","tonyPts":8,"ianPts":11},
  {"id":"1771169067000","timestamp":"2026-02-15T07:24:27","tonyPts":11,"ianPts":9},
  {"id":"1771169075000","timestamp":"2026-02-15T07:24:35","tonyPts":9,"ianPts":11},
  {"id":"1771169082000","timestamp":"2026-02-15T07:24:42","tonyPts":11,"ianPts":8},
  {"id":"1771169088000","timestamp":"2026-02-15T07:24:48","tonyPts":8,"ianPts":11},
  {"id":"1771169107000","timestamp":"2026-02-15T07:25:07","tonyPts":12,"ianPts":10},
  {"id":"1771169114000","timestamp":"2026-02-15T07:25:14","tonyPts":10,"ianPts":12},
  {"id":"1771169135000","timestamp":"2026-02-15T07:25:35","tonyPts":9,"ianPts":11},
  {"id":"1771169140000","timestamp":"2026-02-15T07:25:40","tonyPts":6,"ianPts":11},
  {"id":"1771275406000","timestamp":"2026-02-16T12:56:46","tonyPts":7,"ianPts":11},
  {"id":"1771275442000","timestamp":"2026-02-16T12:57:22","tonyPts":6,"ianPts":11},
  {"id":"1771275447000","timestamp":"2026-02-16T12:57:27","tonyPts":11,"ianPts":8},
  {"id":"1771275452000","timestamp":"2026-02-16T12:57:32","tonyPts":9,"ianPts":11},
  {"id":"1771275457000","timestamp":"2026-02-16T12:57:37","tonyPts":10,"ianPts":12},
  {"id":"1771275462000","timestamp":"2026-02-16T12:57:42","tonyPts":11,"ianPts":7},
  {"id":"1771275475000","timestamp":"2026-02-16T12:57:55","tonyPts":5,"ianPts":11},
  {"id":"1771276004000","timestamp":"2026-02-16T13:06:44","tonyPts":10,"ianPts":12},
  {"id":"1771276239000","timestamp":"2026-02-16T13:10:39","tonyPts":9,"ianPts":11},
  {"id":"1771276516000","timestamp":"2026-02-16T13:15:16","tonyPts":11,"ianPts":9},
  {"id":"1771276712000","timestamp":"2026-02-16T13:18:32","tonyPts":11,"ianPts":6},
  {"id":"1771276947000","timestamp":"2026-02-16T13:22:27","tonyPts":11,"ianPts":8},
  {"id":"1771277477000","timestamp":"2026-02-16T13:31:17","tonyPts":12,"ianPts":10},
  {"id":"1771277703000","timestamp":"2026-02-16T13:35:03","tonyPts":8,"ianPts":11},
  {"id":"1771277926000","timestamp":"2026-02-16T13:38:46","tonyPts":10,"ianPts":12},
  {"id":"1771278104000","timestamp":"2026-02-16T13:41:44","tonyPts":7,"ianPts":11},
  {"id":"1771278576000","timestamp":"2026-02-16T13:49:36","tonyPts":12,"ianPts":10},
  {"id":"1771279053000","timestamp":"2026-02-16T13:57:33","tonyPts":8,"ianPts":11},
  {"id":"1771279221000","timestamp":"2026-02-16T14:00:21","tonyPts":11,"ianPts":5},
  {"id":"1771279375000","timestamp":"2026-02-16T14:02:55","tonyPts":11,"ianPts":3},
  {"id":"1771279579000","timestamp":"2026-02-16T14:06:19","tonyPts":7,"ianPts":11},
  {"id":"1771279920000","timestamp":"2026-02-16T14:12:00","tonyPts":6,"ianPts":11},
  {"id":"1771280343000","timestamp":"2026-02-16T14:19:03","tonyPts":6,"ianPts":11},
  {"id":"1771280514000","timestamp":"2026-02-16T14:21:54","tonyPts":11,"ianPts":8},
  {"id":"1771280686000","timestamp":"2026-02-16T14:24:46","tonyPts":11,"ianPts":9},
  {"id":"1771280856000","timestamp":"2026-02-16T14:27:36","tonyPts":6,"ianPts":11},
  {"id":"1771281022000","timestamp":"2026-02-16T14:30:22","tonyPts":8,"ianPts":11},
  {"id":"1772345824000","timestamp":"2026-02-28T22:17:04","tonyPts":11,"ianPts":7},
  {"id":"1772345979000","timestamp":"2026-02-28T22:19:39","tonyPts":7,"ianPts":11},
  {"id":"1772346120000","timestamp":"2026-02-28T22:22:00","tonyPts":5,"ianPts":11},
  {"id":"1772346322000","timestamp":"2026-02-28T22:25:22","tonyPts":12,"ianPts":10},
  {"id":"1772346535000","timestamp":"2026-02-28T22:28:55","tonyPts":11,"ianPts":9},
  {"id":"1772346660000","timestamp":"2026-02-28T22:31:00","tonyPts":7,"ianPts":11},
  {"id":"1772347054000","timestamp":"2026-02-28T22:37:34","tonyPts":8,"ianPts":11},
  {"id":"1772347210000","timestamp":"2026-02-28T22:40:10","tonyPts":11,"ianPts":9},
  {"id":"1772347316000","timestamp":"2026-02-28T22:41:56","tonyPts":4,"ianPts":11},
  {"id":"1772347468000","timestamp":"2026-02-28T22:44:28","tonyPts":6,"ianPts":11},
  {"id":"1772347632000","timestamp":"2026-02-28T22:47:12","tonyPts":11,"ianPts":3},
  {"id":"1772347986000","timestamp":"2026-02-28T22:53:06","tonyPts":11,"ianPts":8},
  {"id":"1772347987000","timestamp":"2026-02-28T22:53:07","tonyPts":11,"ianPts":8},
  {"id":"1772348144000","timestamp":"2026-02-28T22:55:44","tonyPts":6,"ianPts":11},
  {"id":"1772348310000","timestamp":"2026-02-28T22:58:30","tonyPts":11,"ianPts":9},
  {"id":"1772348496000","timestamp":"2026-02-28T23:01:36","tonyPts":8,"ianPts":11},
  {"id":"1772348826000","timestamp":"2026-02-28T23:07:06","tonyPts":7,"ianPts":11},
  {"id":"1772348936000","timestamp":"2026-02-28T23:08:56","tonyPts":1,"ianPts":11},
  {"id":"1772349094000","timestamp":"2026-02-28T23:11:34","tonyPts":8,"ianPts":11},
  {"id":"1775270968000","timestamp":"2026-04-03T19:49:28","tonyPts":12,"ianPts":14},
  {"id":"1775271154000","timestamp":"2026-04-03T19:52:34","tonyPts":4,"ianPts":11},
  {"id":"1775271400000","timestamp":"2026-04-03T19:56:40","tonyPts":10,"ianPts":12},
  {"id":"1775271640000","timestamp":"2026-04-03T20:00:40","tonyPts":13,"ianPts":11},
  {"id":"1775272077000","timestamp":"2026-04-03T20:07:57","tonyPts":11,"ianPts":8},
  {"id":"1775272404000","timestamp":"2026-04-03T20:13:24","tonyPts":9,"ianPts":11},
  {"id":"1775272630000","timestamp":"2026-04-03T20:17:10","tonyPts":7,"ianPts":11},
  {"id":"1775272882000","timestamp":"2026-04-03T20:21:22","tonyPts":9,"ianPts":11},
  {"id":"1775273428000","timestamp":"2026-04-03T20:30:28","tonyPts":11,"ianPts":6},
  {"id":"1775273609000","timestamp":"2026-04-03T20:33:29","tonyPts":7,"ianPts":11},
  {"id":"1775273758000","timestamp":"2026-04-03T20:35:58","tonyPts":7,"ianPts":11},
  {"id":"1775273971000","timestamp":"2026-04-03T20:39:31","tonyPts":11,"ianPts":9},
  {"id":"1775274116000","timestamp":"2026-04-03T20:41:56","tonyPts":11,"ianPts":3},
  {"id":"1775274485000","timestamp":"2026-04-03T20:48:05","tonyPts":9,"ianPts":11},
  {"id":"1775274629000","timestamp":"2026-04-03T20:50:29","tonyPts":9,"ianPts":11},
  {"id":"1775274804000","timestamp":"2026-04-03T20:53:24","tonyPts":11,"ianPts":8},
  {"id":"1775274973000","timestamp":"2026-04-03T20:56:13","tonyPts":7,"ianPts":11}
];

function loadSampleData() {
  if (games.length > 0 && !confirm('Replace all data with recorded game history?')) return;
  games = JSON.parse(JSON.stringify(REAL_GAME_DATA));
  saveGames(games);
  showToast('216 games loaded!');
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
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ── PWA ───────────────────────────────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// ── Init ──────────────────────────────────────────────────────────────────────
if (games.length === 0) {
  games = JSON.parse(JSON.stringify(REAL_GAME_DATA));
  saveGames(games);
}
renderStats();
