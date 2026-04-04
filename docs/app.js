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
  }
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

  // Big Ones won (each = winning a race to 11 sets)
  const tonyBig = matches.reduce((s, m) => s + (m.tonyBig || 0), 0);
  const ianBig  = matches.reduce((s, m) => s + (m.ianBig  || 0), 0);

  // Current Big One race: sets won since last Big One clincher
  let ianRace = 0, tonyRace = 0;
  for (let k = matches.length - 1; k >= 0; k--) {
    if (matches[k].ianBig || matches[k].tonyBig) break;
    if (matches[k].winner === 'Ian')  ianRace++;
    else                               tonyRace++;
  }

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
    tonySets, ianSets, tonyBig, ianBig, ianRace, tonyRace,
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
  document.getElementById('tony-big').textContent    = s.tonyBig + ` (${s.tonyRace}/11)`;
  document.getElementById('tony-ppg').textContent    = s.tonyPpg;

  document.getElementById('ian-wr').textContent      = s.ianWinPct + '%';
  document.getElementById('ian-streak').textContent  = s.ianStreak > 0 ? `🔥 ${s.ianStreak}` : '—';
  document.getElementById('ian-sets').textContent    = s.ianSets;
  document.getElementById('ian-big').textContent     = s.ianBig + ` (${s.ianRace}/11)`;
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

// ── Log Set Form ──────────────────────────────────────────────────────────────

// Returns 'Tony', 'Ian', or null if game isn't finished yet
function gameWinner(tonyPts, ianPts) {
  if (isNaN(tonyPts) || isNaN(ianPts) || tonyPts === '' || ianPts === '') return null;
  const hi = Math.max(tonyPts, ianPts), lo = Math.min(tonyPts, ianPts);
  if (hi >= 11 && hi - lo >= 2) return tonyPts > ianPts ? 'Tony' : 'Ian';
  return null;
}

function getCurrentRace() {
  let ian = 0, tony = 0;
  for (let i = matches.length - 1; i >= 0; i--) {
    if (matches[i].ianBig || matches[i].tonyBig) break;
    if (matches[i].winner === 'Ian') ian++; else tony++;
  }
  return { ian, tony };
}

function addLogGame() {
  const list = document.getElementById('log-games-list');
  const idx  = list.children.length;
  const row  = document.createElement('div');
  row.className = 'game-score-row';
  row.dataset.idx = idx;
  row.innerHTML = `
    <input class="score-input tony-input" type="number" min="0" max="99" placeholder="—"
      inputmode="numeric" oninput="updateLogTallies()">
    <span class="score-vs">–</span>
    <input class="score-input ian-input"  type="number" min="0" max="99" placeholder="—"
      inputmode="numeric" oninput="updateLogTallies()">
    <button class="remove-game-btn" onclick="removeLogGame(this)">✕</button>
  `;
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
  let tonyG = 0, ianG = 0;
  const games = [];

  rows.forEach(row => {
    const tonyPts = parseInt(row.querySelector('.tony-input').value);
    const ianPts  = parseInt(row.querySelector('.ian-input').value);
    const tonyEl  = row.querySelector('.tony-input');
    const ianEl   = row.querySelector('.ian-input');
    const w = gameWinner(tonyPts, ianPts);

    // Highlight winner side
    tonyEl.classList.toggle('winner-tony', w === 'Tony');
    tonyEl.classList.toggle('winner-ian',  w === 'Ian');
    ianEl.classList.toggle('winner-tony',  w === 'Tony');
    ianEl.classList.toggle('winner-ian',   w === 'Ian');

    if (w === 'Tony') { tonyG++; games.push({ tonyPts, ianPts }); }
    else if (w === 'Ian') { ianG++;  games.push({ tonyPts, ianPts }); }
  });

  document.getElementById('tally-tony-count').textContent = tonyG;
  document.getElementById('tally-ian-count').textContent  = ianG;
  document.getElementById('tally-tony-side').classList.toggle('leader', tonyG > ianG);
  document.getElementById('tally-ian-side').classList.toggle('leader',  ianG  > tonyG);

  // Set winner = first to 4 games
  const setWinner = tonyG >= 4 ? 'Tony' : ianG >= 4 ? 'Ian' : null;
  const banner = document.getElementById('set-winner-banner');
  const btn    = document.getElementById('save-set-btn');

  if (setWinner) {
    const race = getCurrentRace();
    const newRaceCount = setWinner === 'Ian' ? race.ian + 1 : race.tony + 1;
    const bigOneMsg = newRaceCount >= 11 ? ' 🏆 BIG ONE!' : ` (${newRaceCount}/11)`;
    banner.textContent = `${setWinner} wins the set!${bigOneMsg}`;
    banner.className   = `set-winner-banner ${setWinner.toLowerCase()}`;
    banner.style.display = 'block';
    btn.disabled = false;
  } else {
    banner.style.display = 'none';
    btn.disabled = true;
  }
}

function resetLogForm() {
  document.getElementById('log-games-list').innerHTML = '';
  document.getElementById('tally-tony-count').textContent = '0';
  document.getElementById('tally-ian-count').textContent  = '0';
  document.getElementById('set-winner-banner').style.display = 'none';
  document.getElementById('save-set-btn').disabled = true;
}

function updateRaceDisplay() {
  const race = getCurrentRace();
  document.getElementById('race-tony-count').textContent = race.tony;
  document.getElementById('race-ian-count').textContent  = race.ian;
  document.getElementById('race-tony-side').classList.toggle('leader', race.tony > race.ian);
  document.getElementById('race-ian-side').classList.toggle('leader',  race.ian  > race.tony);
}

function saveSet() {
  const rows = document.querySelectorAll('.game-score-row');
  const games = [];
  let tonyG = 0, ianG = 0;

  rows.forEach(row => {
    const tonyPts = parseInt(row.querySelector('.tony-input').value);
    const ianPts  = parseInt(row.querySelector('.ian-input').value);
    const w = gameWinner(tonyPts, ianPts);
    if (w) {
      games.push({ tonyPts, ianPts });
      if (w === 'Tony') tonyG++; else ianG++;
    }
  });

  const setWinner = tonyG >= 4 ? 'Tony' : ianG >= 4 ? 'Ian' : null;
  if (!setWinner) { showToast('First to 4 games wins — keep playing!', true); return; }

  const race = getCurrentRace();
  const ianBig  = (setWinner === 'Ian'  && race.ian  + 1 >= 11) ? 1 : 0;
  const tonyBig = (setWinner === 'Tony' && race.tony + 1 >= 11) ? 1 : 0;

  matches.push({
    id: String(Date.now()),
    timestamp: new Date().toISOString(),
    winner:   setWinner,
    tonySets: tonyG,
    ianSets:  ianG,
    tonyBig, ianBig, games
  });

  saveMatches(matches);
  resetLogForm();

  const bigMsg = ianBig ? ' 🏆 Ian wins a Big One!' : tonyBig ? ' 🏆 Tony wins a Big One!' : '';
  showToast(`${setWinner} wins! ${tonyG}–${ianG} games.${bigMsg}`);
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

// ── Match Data ────────────────────────────────────────────────────────────────
const REAL_MATCH_DATA = [{"id": "1763935183000", "timestamp": "2025-11-23T13:59:43", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 5}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 6}]}, {"id": "1763936527000", "timestamp": "2025-11-23T14:22:07", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 9}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 15, "tonyPts": 13}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1763938051000", "timestamp": "2025-11-23T14:47:31", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 12, "tonyPts": 10}, {"ianPts": 7, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 7, "tonyPts": 11}]}, {"id": "1763939369000", "timestamp": "2025-11-23T15:09:29", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 7}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 3, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1764299611000", "timestamp": "2025-11-27T19:13:31", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 8}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 6}]}, {"id": "1764300713000", "timestamp": "2025-11-27T19:31:53", "winner": "Tony", "tonySets": 3, "ianSets": 1, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 7, "tonyPts": 11}]}, {"id": "1764301434000", "timestamp": "2025-11-27T19:43:54", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 8, "tonyPts": 11}]}, {"id": "1766210872000", "timestamp": "2025-12-19T22:07:52", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 7, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 4}]}, {"id": "1766212085000", "timestamp": "2025-12-19T22:28:05", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 7}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 9}]}, {"id": "1766213485000", "timestamp": "2025-12-19T22:51:25", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 7, "tonyPts": 11}, {"ianPts": 7, "tonyPts": 11}]}, {"id": "1766215286000", "timestamp": "2025-12-19T23:21:26", "winner": "Ian", "tonySets": 3, "ianSets": 4, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 3}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 13}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 9}]}, {"id": "1766723590000", "timestamp": "2025-12-25T20:33:10", "winner": "Tony", "tonySets": 4, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 7, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 5}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 8, "tonyPts": 11}]}, {"id": "1766724339000", "timestamp": "2025-12-25T20:45:39", "winner": "Ian", "tonySets": 0, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1766725259000", "timestamp": "2025-12-25T21:00:59", "winner": "Tony", "tonySets": 3, "ianSets": 1, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 9, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 3, "tonyPts": 11}]}, {"id": "1766726083000", "timestamp": "2025-12-25T21:14:43", "winner": "Ian", "tonySets": 0, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1766727370000", "timestamp": "2025-12-25T21:36:10", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 12, "tonyPts": 10}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}]}, {"id": "1766728912000", "timestamp": "2025-12-25T22:01:52", "winner": "Ian", "tonySets": 3, "ianSets": 4, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 9}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 10, "tonyPts": 12}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1766730271000", "timestamp": "2025-12-25T22:24:31", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 5}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 12, "tonyPts": 10}, {"ianPts": 11, "tonyPts": 6}]}, {"id": "1767494996000", "timestamp": "2026-01-03T18:49:56", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 1, "games": [{"ianPts": 11, "tonyPts": 8}, {"ianPts": 10, "tonyPts": 12}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1767496279000", "timestamp": "2026-01-03T19:11:19", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 17, "tonyPts": 15}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 12, "tonyPts": 10}]}, {"id": "1767497036000", "timestamp": "2026-01-03T19:23:56", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 4}, {"ianPts": 9, "tonyPts": 11}]}, {"id": "1767508128000", "timestamp": "2026-01-03T22:28:48", "winner": "Ian", "tonySets": 3, "ianSets": 4, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 6}, {"ianPts": 4, "tonyPts": 11}, {"ianPts": 7, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 1}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 2}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1767509599000", "timestamp": "2026-01-03T22:53:19", "winner": "Ian", "tonySets": 3, "ianSets": 4, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 9, "tonyPts": 11}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 6}]}, {"id": "1767510454000", "timestamp": "2026-01-03T23:07:34", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 14, "tonyPts": 12}]}, {"id": "1767561600000", "timestamp": "2026-01-04T13:20:00", "winner": "Tony", "tonySets": 3, "ianSets": 1, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 5}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 10, "tonyPts": 12}]}, {"id": "1767562719000", "timestamp": "2026-01-04T13:38:39", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 9, "tonyPts": 11}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}]}, {"id": "1767563911000", "timestamp": "2026-01-04T13:58:31", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 6}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 10, "tonyPts": 12}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 12, "tonyPts": 10}]}, {"id": "1768713350000", "timestamp": "2026-01-17T21:15:50", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 5}]}, {"id": "1768715733000", "timestamp": "2026-01-17T21:55:33", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 7}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1768716327000", "timestamp": "2026-01-17T22:05:27", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 6, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1771169114000", "timestamp": "2026-02-15T07:25:14", "winner": "Ian", "tonySets": 3, "ianSets": 3, "tonyBig": 0, "ianBig": 1, "games": [{"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 10, "tonyPts": 12}, {"ianPts": 12, "tonyPts": 10}]}, {"id": "1771275406000", "timestamp": "2026-02-16T12:56:46", "winner": "Ian", "tonySets": 0, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1771275462000", "timestamp": "2026-02-16T12:57:42", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 6}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 12, "tonyPts": 10}, {"ianPts": 7, "tonyPts": 11}]}, {"id": "1771276947000", "timestamp": "2026-02-16T13:22:27", "winner": "Tony", "tonySets": 3, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 5}, {"ianPts": 12, "tonyPts": 10}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 6, "tonyPts": 11}, {"ianPts": 8, "tonyPts": 11}]}, {"id": "1771278104000", "timestamp": "2026-02-16T13:41:44", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 10, "tonyPts": 12}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 12, "tonyPts": 10}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1771279920000", "timestamp": "2026-02-16T14:12:00", "winner": "Ian", "tonySets": 3, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 10, "tonyPts": 12}, {"ianPts": 11, "tonyPts": 8}, {"ianPts": 5, "tonyPts": 11}, {"ianPts": 3, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 6}]}, {"id": "1771281022000", "timestamp": "2026-02-16T14:30:22", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 6}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1772346660000", "timestamp": "2026-02-28T22:31:00", "winner": "Ian", "tonySets": 3, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 7, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 5}, {"ianPts": 10, "tonyPts": 12}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}]}, {"id": "1772347632000", "timestamp": "2026-02-28T22:47:12", "winner": "Ian", "tonySets": 2, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 8}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 4}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 3, "tonyPts": 11}]}, {"id": "1772348496000", "timestamp": "2026-02-28T23:01:36", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 8, "tonyPts": 11}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 6}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1772349094000", "timestamp": "2026-02-28T23:11:34", "winner": "Ian", "tonySets": 0, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 1}, {"ianPts": 11, "tonyPts": 8}]}, {"id": "1775271640000", "timestamp": "2026-04-03T20:00:40", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 14, "tonyPts": 12}, {"ianPts": 11, "tonyPts": 4}, {"ianPts": 12, "tonyPts": 10}, {"ianPts": 11, "tonyPts": 13}]}, {"id": "1775272882000", "timestamp": "2026-04-03T20:21:22", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 9}]}, {"id": "1775274116000", "timestamp": "2026-04-03T20:41:56", "winner": "Tony", "tonySets": 3, "ianSets": 2, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 6, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 11, "tonyPts": 7}, {"ianPts": 9, "tonyPts": 11}, {"ianPts": 3, "tonyPts": 11}]}, {"id": "1775274973000", "timestamp": "2026-04-03T20:56:13", "winner": "Ian", "tonySets": 1, "ianSets": 3, "tonyBig": 0, "ianBig": 0, "games": [{"ianPts": 11, "tonyPts": 9}, {"ianPts": 11, "tonyPts": 9}, {"ianPts": 8, "tonyPts": 11}, {"ianPts": 11, "tonyPts": 7}]}];

function loadSampleData() {
  if (matches.length > 0 && !confirm('Replace all data with real match history?')) return;
  matches = JSON.parse(JSON.stringify(REAL_MATCH_DATA));
  saveMatches(matches);
  showToast('45 matches loaded!');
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
// Auto-load real data on first visit
if (matches.length === 0) {
  matches = JSON.parse(JSON.stringify(REAL_MATCH_DATA));
  saveMatches(matches);
}
renderStats();
