'use strict';

// ── Pacific Time ──────────────────────────────────────────────────────────────
// Every day boundary and displayed time uses Pacific Time, whatever the device's
// own zone. Games are saved as UTC instants ("…Z"); the original CSV games carry
// no zone and are already Pacific wall-clock times.
const PACIFIC = 'America/Los_Angeles';
const pacificDayFmt = new Intl.DateTimeFormat('en-CA',
  { timeZone: PACIFIC, year: 'numeric', month: '2-digit', day: '2-digit' });
const hasZone = ts => /(Z|[+-]\d\d:?\d\d)$/.test(ts);

// Pacific calendar day as 'YYYY-MM-DD', for a Date or a saved timestamp.
function pacificDay(t) {
  if (typeof t === 'string' && !hasZone(t)) return t.slice(0, 10);
  return pacificDayFmt.format(new Date(t));
}
// Pacific wall-clock 'YYYY-MM-DD HH:MM:SS' for a saved timestamp; sorts as text.
const pacificClockFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: PACIFIC,
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function pacificClock(ts) {
  return hasZone(ts) ? pacificClockFmt.format(new Date(ts)) : ts.slice(0, 19).replace('T', ' ');
}
// Label a 'YYYY-MM-DD' day. Formatted in UTC so no zone can shift the date.
function dayLabel(day, opts) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString([], { ...opts, timeZone: 'UTC' });
}

// ── Storage ──────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'pingpong_v2';

function loadGames() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}
// Persist locally (instant cache) and push to the cloud so every device stays in sync.
function saveGames(g) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(g));
  if (!cloud.applyingRemote) cloud.push(g);
}

// ── Cloud sync (Firestore) ────────────────────────────────────────────────────
// One shared document holds the full games array; an onSnapshot listener keeps
// all devices live. Falls back silently to local-only storage if unavailable.
const FB_CONFIG = {
  apiKey: 'AIzaSyBVNnJ_REFSb6Bdze7VpIEeTcJzPfKTVZk',
  authDomain: 'ngo-ping-pong.firebaseapp.com',
  projectId: 'ngo-ping-pong',
  storageBucket: 'ngo-ping-pong.firebasestorage.app',
  messagingSenderId: '200179556897',
  appId: '1:200179556897:ios:6c86fd7691448f90cef960'
};

const cloud = {
  col: null,
  doc: null,
  applyingRemote: false,
  ready: false,

  init() {
    if (typeof firebase === 'undefined' || !firebase.initializeApp) { this.status('offline'); return; }
    try {
      firebase.initializeApp(FB_CONFIG);
      this.col = firebase.firestore().collection('pingpong');
      this.doc = this.col.doc('shared');
      this.doc.onSnapshot(
        snap => {
          const data = snap.data();
          if (snap.exists && data && Array.isArray(data.games)) {
            this.applyingRemote = true;
            games = data.games;
            saveGames(games);          // refresh local cache only (push suppressed)
            this.applyingRemote = false;
            this.ready = true;
            this.status('synced');
            rerenderActive();
          } else if (!snap.exists) {
            this.push(games);          // first run — seed the shared doc from this device
          }
        },
        () => this.status('error')
      );
    } catch (e) { this.status('error'); }
  },

  push(g) {
    if (!this.doc) return;
    this.doc.set({ games: g, updatedAt: Date.now() }).then(() => this.status('synced'))
                                                      .catch(() => this.status('error'));
  },

  // Copy the current games to a timestamped backup doc before anything
  // destructive, so an accidental wipe can always be rolled back.
  // Resolves true only if the backup is safely stored.
  snapshot(g, reason) {
    if (!g || !g.length) return Promise.resolve(true);   // nothing worth saving
    if (!this.col) return Promise.resolve(false);        // offline — cannot protect
    const id = 'backup_' + new Date().toISOString().replace(/[:.]/g, '-');
    return this.col.doc(id)
      .set({ games: g, count: g.length, reason: reason || 'manual', updatedAt: Date.now() })
      .then(() => true).catch(() => false);
  },

  status(state) {
    const el = document.getElementById('sync-status');
    if (!el) return;
    el.className = 'sync-status ' + state;
    el.title = { synced: 'Synced live across devices', offline: 'Offline — saved on this device',
                 error: 'Cloud unavailable — saved on this device' }[state] || '';
  }
};

// Re-render whichever tab is currently visible (used when remote data arrives).
function rerenderActive() {
  const active = document.querySelector('.view.active');
  if (!active) return;
  if (active.id === 'view-stats')   renderStats();
  if (active.id === 'view-history') renderHistory();
  if (active.id === 'view-log')   { updateRaceDisplay(); updateLogTallies(); }
}

// ── Pre-history Big Ones (won before data recording began) ────────────────────
const HIST_TONY_BO = 1;  // Tony won the very first Big One
const HIST_IAN_BO  = 1;  // Ian won the second Big One

// ── State ─────────────────────────────────────────────────────────────────────
let games = loadGames();
let winRateChart   = null;  // set win rate
let cumulativeChart = null; // set cumulative
let bigOneWRChart  = null;  let bigOneCumChart = null;
let gameWRChart    = null;  let gameCumChart   = null;
let pointsWRChart  = null;  let pointsCumChart = null;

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

  // Total Big Ones including pre-history ones
  const tonyBO = s.tonyBO + HIST_TONY_BO;
  const ianBO  = s.ianBO  + HIST_IAN_BO;

  function pct(a, b) { return (a + b) ? Math.round((a / (a + b)) * 100) : 0; }

  // ── Streaks (current trailing + longest in a row) ──
  // seq: array of booleans, true = Tony won that game/set/big one
  function streaks(seq) {
    let tonyMax = 0, ianMax = 0, run = 0, who = null;
    seq.forEach(t => {
      run = (t === who) ? run + 1 : 1; who = t;
      if (t) tonyMax = Math.max(tonyMax, run); else ianMax = Math.max(ianMax, run);
    });
    let tonyCur = 0, ianCur = 0;
    for (let i = seq.length - 1; i >= 0 &&  seq[i]; i--) tonyCur++;
    for (let i = seq.length - 1; i >= 0 && !seq[i]; i--) ianCur++;
    return { tonyCur, ianCur, tonyMax, ianMax };
  }

  const gameSeq = games.map(g => g.tonyPts > g.ianPts);
  const setSeq  = s.setHistory.map(h => h.tonyWon);
  // Big Ones: pre-history B1 (Tony), B2 (Ian), then recorded big ones
  const bigSeq  = [true, false, ...s.bigHistory.map(h => h.tonyWon)];

  const gameStk = streaks(gameSeq);
  const setStk  = streaks(setSeq);
  const bigStk  = streaks(bigSeq);

  // Avg games won per set (player-specific)
  const totalSets = s.setHistory.length;
  const tonyAvgGPS = totalSets ? (s.tonyTotalGames / totalSets).toFixed(1) : '—';
  const ianAvgGPS  = totalSets ? (s.ianTotalGames  / totalSets).toFixed(1) : '—';

  // Avg sets won per recorded Big One (excludes pre-history ones with no set data)
  let tonySumSets = 0, ianSumSets = 0;
  s.bigHistory.forEach(bh => {
    const sh = s.setHistory.find(h => h.gameIdx === bh.gameIdx);
    if (sh) { tonySumSets += sh.tonySW; ianSumSets += sh.ianSW; }
  });
  const recBOs = s.bigHistory.length;
  const tonyAvgSPB = recBOs ? (tonySumSets / recBOs).toFixed(1) : '—';
  const ianAvgSPB  = recBOs ? (ianSumSets  / recBOs).toFixed(1) : '—';

  const gameCount = s.tonyTotalGames + s.ianTotalGames;

  // ── Trend: Sets (one entry per completed set) ──
  let stTony = 0, stIan = 0;
  const setTrend = s.setHistory.map((h, i) => {
    if (h.tonyWon) stTony++; else stIan++;
    return {
      label: `S${i + 1}`,
      tonyWR: Math.round((stTony / (i + 1)) * 100),
      ianWR:  Math.round((stIan  / (i + 1)) * 100),
      tonyCum: stTony, ianCum: stIan
    };
  });

  // ── Trend: Big Ones (pre-history first, then recorded) ──
  const bigOneTrend = (() => {
    let tbTot = 0, ibTot = 0;
    const entries = [];
    // Historical: Tony wins B1, Ian wins B2
    tbTot++;
    entries.push({ label: 'B1', tonyWR: 100, ianWR: 0, tonyCum: tbTot, ianCum: ibTot });
    ibTot++;
    entries.push({ label: 'B2', tonyWR: pct(tbTot, ibTot), ianWR: pct(ibTot, tbTot), tonyCum: tbTot, ianCum: ibTot });
    // Recorded
    s.bigHistory.forEach((bh, i) => {
      if (bh.tonyWon) tbTot++; else ibTot++;
      const n = i + 3;
      entries.push({ label: `B${n}`, tonyWR: pct(tbTot, ibTot), ianWR: pct(ibTot, tbTot), tonyCum: tbTot, ianCum: ibTot });
    });
    return entries;
  })();

  // ── Trend: Games & Points (one entry per individual game) ──
  let tgTot = 0, igTot = 0, tpTot = 0, ipTot = 0;
  const gameTrend = [], pointsTrend = [];
  games.forEach((g, i) => {
    const tonyWon = g.tonyPts > g.ianPts;
    if (tonyWon) tgTot++; else igTot++;
    tpTot += g.tonyPts; ipTot += g.ianPts;
    const n = i + 1;
    gameTrend.push({
      label: `G${n}`,
      tonyWR: Math.round((tgTot / n) * 100),
      ianWR:  Math.round((igTot / n) * 100),
      tonyCum: tgTot, ianCum: igTot
    });
    pointsTrend.push({
      label: `G${n}`,
      tonyWR: Math.round((tpTot / (tpTot + ipTot)) * 100),
      ianWR:  Math.round((ipTot / (tpTot + ipTot)) * 100),
      tonyCum: tpTot, ianCum: ipTot
    });
  });

  return {
    total: games.length, totalSets,
    // Scoreboard values
    tonySetWins, ianSetWins,
    tonyGameWins: s.tonyTotalGames, ianGameWins: s.ianTotalGames,
    tonyBO, ianBO,
    // Win rates by level are formatted at render time (see `share`), so each
    // level can carry its own decimal precision.
    tonyPts: s.tonyTotalPts, ianPts: s.ianTotalPts,
    tonyGamesWon: s.tonyTotalGames, ianGamesWon: s.ianTotalGames,
    // Current race/set state (live in-progress counts)
    tonyRace: s.tonySW, ianRace: s.ianSW,   // sets in current Big One
    tonyGW: s.tonyGW,   ianGW:  s.ianGW,    // games in current Set
    // Player card stats — current & max streaks at each level
    tonyGameStreak: gameStk.tonyCur, ianGameStreak: gameStk.ianCur,
    tonySetStreak:  setStk.tonyCur,  ianSetStreak:  setStk.ianCur,
    tonyBigStreak:  bigStk.tonyCur,  ianBigStreak:  bigStk.ianCur,
    tonyGameStreakMax: gameStk.tonyMax, ianGameStreakMax: gameStk.ianMax,
    tonySetStreakMax:  setStk.tonyMax,  ianSetStreakMax:  setStk.ianMax,
    tonyBigStreakMax:  bigStk.tonyMax,  ianBigStreakMax:  bigStk.ianMax,
    tonyPpg:    gameCount ? (s.tonyTotalPts / gameCount).toFixed(1) : '—',
    ianPpg:     gameCount ? (s.ianTotalPts  / gameCount).toFixed(1) : '—',
    tonyAvgGPS, ianAvgGPS,
    tonyAvgSPB, ianAvgSPB,
    // Chart data
    setTrend, bigOneTrend, gameTrend, pointsTrend,
    setHistory: s.setHistory
  };
}

// ── Points by day ─────────────────────────────────────────────────────────────
const PREV_DAYS = 3;   // earlier days played to show beneath today

// Point totals per Pacific calendar day: today (even if empty), then the most
// recent earlier days with games, newest first.
function calcDailyPoints(gameList, now = new Date()) {
  const today = pacificDay(now);
  const days = new Map([[today, { day: today, count: 0, tonyPts: 0, ianPts: 0 }]]);
  gameList.forEach(g => {
    const day = pacificDay(g.timestamp);
    if (!days.has(day)) days.set(day, { day, count: 0, tonyPts: 0, ianPts: 0 });
    const t = days.get(day);
    t.count++;
    t.tonyPts += (g.tonyPts || 0);
    t.ianPts  += (g.ianPts  || 0);
  });
  const previous = [...days.values()].filter(d => d.day < today)
    .sort((a, b) => b.day.localeCompare(a.day)).slice(0, PREV_DAYS);
  return { today: days.get(today), previous };
}

let dailyRenderedOn = '';   // the day the card was last drawn for
function renderDailyPoints() {
  const now = new Date();
  dailyRenderedOn = pacificDay(now);
  const el = document.getElementById('daily-points');
  if (!el) return;
  const { today: t, previous } = calcDailyPoints(games, now);
  // Ian's share is the remainder, so the two rounded figures always total 100.
  const tonyPct = d => (d.tonyPts / ((d.tonyPts + d.ianPts) || 1) * 100).toFixed(1);
  const ianPct  = d => (100 - tonyPct(d)).toFixed(1);
  const gamesLabel = n => `${n} game${n === 1 ? '' : 's'}`;
  const bar = d => `
    <div class="wr-bar">
      <div class="wr-fill-tony" style="width:${tonyPct(d)}%"></div>
      <div class="wr-fill-ian"  style="width:${ianPct(d)}%"></div>
    </div>`;

  const todayHtml = t.count ? `
    <div class="today-row">
      <span class="sb-val tony sm ${t.tonyPts > t.ianPts ? 'leader' : ''}">${tonyPct(t)}%</span>
      <span class="sb-level">Today<br><span class="sb-sublabel">${gamesLabel(t.count)}</span></span>
      <span class="sb-val ian sm ${t.ianPts > t.tonyPts ? 'leader' : ''}">${ianPct(t)}%</span>
    </div>
    ${bar(t)}
    <div class="today-row today-sub">
      <span>${t.tonyPts} pts</span>
      <span>${t.ianPts} pts</span>
    </div>` : '<div class="no-data">No games logged today.</div>';

  const previousHtml = previous.map(d => {
    const label = dayLabel(d.day, { weekday: 'short', month: 'short', day: 'numeric',
      year: d.day.slice(0, 4) !== t.day.slice(0, 4) ? 'numeric' : undefined });
    return `
      <div class="wr-row">
        <div class="wr-label">${label} · ${gamesLabel(d.count)}</div>
        <div class="wr-body">
          <div class="wr-nums">
            <span class="wr-tony">${d.tonyPts} pts · <strong>${tonyPct(d)}%</strong></span>
            <span class="wr-ian"><strong>${ianPct(d)}%</strong> · ${d.ianPts} pts</span>
          </div>
          ${bar(d)}
        </div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <div class="sb-names">
      <span class="sb-name tony">Tony</span>
      <span class="sb-name ian">Ian</span>
    </div>
    ${todayHtml}
    ${previousHtml ? `<div class="prev-days">${previousHtml}</div>` : ''}`;
}

// An installed app can stay open overnight; start a fresh "today" on return.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dailyRenderedOn !== pacificDay(new Date())) renderDailyPoints();
});

function renderStats() {
  renderDailyPoints();
  const s = calcStats();
  if (!s) {
    ['sb-tony-big','sb-ian-big','sb-tony-sets','sb-ian-sets','sb-tony-games','sb-ian-games',
     'live-tony-sets','live-ian-sets','live-tony-games','live-ian-games',
     'tony-game-streak','tony-set-streak','tony-big-streak',
     'tony-game-streak-max','tony-set-streak-max','tony-big-streak-max',
     'tony-ppg','tony-avg-gps','tony-avg-spb',
     'ian-game-streak','ian-set-streak','ian-big-streak',
     'ian-game-streak-max','ian-set-streak-max','ian-big-streak-max',
     'ian-ppg','ian-avg-gps','ian-avg-spb'].forEach(id => {
      const el = document.getElementById(id); if (el) el.textContent = '—';
    });
    document.getElementById('recent-list').innerHTML = '<div class="no-data">No games yet. Log your first session!</div>';
    const bd = document.getElementById('winrates-breakdown');
    if (bd) bd.innerHTML = '';
    renderCharts(null);
    return;
  }

  // ── Live Scoreboard ──
  const setEl = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
  const lead = (tonyId, ianId, tv, iv) => {
    document.getElementById(tonyId)?.classList.toggle('leader', tv > iv);
    document.getElementById(ianId)?.classList.toggle('leader',  iv > tv);
  };
  // Big Ones — lifetime won (the live tally)
  setEl('sb-tony-big', s.tonyBO);
  setEl('sb-ian-big',  s.ianBO);
  lead('sb-tony-big', 'sb-ian-big', s.tonyBO, s.ianBO);
  // Sets — live in current Big One, lifetime beneath
  setEl('live-tony-sets', s.tonyRace);
  setEl('live-ian-sets',  s.ianRace);
  setEl('sb-tony-sets', `${s.tonySetWins} lifetime`);
  setEl('sb-ian-sets',  `${s.ianSetWins} lifetime`);
  lead('live-tony-sets', 'live-ian-sets', s.tonyRace, s.ianRace);
  // Games — live in current Set, lifetime beneath
  setEl('live-tony-games', s.tonyGW);
  setEl('live-ian-games',  s.ianGW);
  setEl('sb-tony-games', `${s.tonyGameWins} lifetime`);
  setEl('sb-ian-games',  `${s.ianGameWins} lifetime`);
  lead('live-tony-games', 'live-ian-games', s.tonyGW, s.ianGW);

  // ── Win Rates by Level ──
  const bd = document.getElementById('winrates-breakdown');
  if (bd) {
    // Share of the level, to `dp` decimals. Points and games are numerous
    // enough to warrant thousandths; sets and big ones read cleaner at
    // hundredths, where one result still moves the number visibly.
    const share = (a, b, dp) => (a + b) ? (a / (a + b) * 100).toFixed(dp) : (0).toFixed(dp);
    bd.innerHTML = [
      { label: 'Points',   tonyPct: share(s.tonyPts, s.ianPts, 3),
                           ianPct:  share(s.ianPts, s.tonyPts, 3),
        tonyVal: `${s.tonyPts} pts`,       ianVal: `${s.ianPts} pts` },
      { label: 'Games',    tonyPct: share(s.tonyGameWins, s.ianGameWins, 3),
                           ianPct:  share(s.ianGameWins, s.tonyGameWins, 3),
        tonyVal: `${s.tonyGameWins} won`,  ianVal: `${s.ianGameWins} won` },
      { label: 'Sets',     tonyPct: share(s.tonySetWins, s.ianSetWins, 2),
                           ianPct:  share(s.ianSetWins, s.tonySetWins, 2),
        tonyVal: `${s.tonySetWins} won`,   ianVal: `${s.ianSetWins} won` },
      { label: 'Big Ones', tonyPct: share(s.tonyBO, s.ianBO, 2),
                           ianPct:  share(s.ianBO, s.tonyBO, 2),
        tonyVal: `${s.tonyBO} won`,        ianVal: `${s.ianBO} won` }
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

  // ── Player Stat Cards ──
  const cur = n => n > 0 ? `🔥 ${n}` : '—';
  setEl('tony-game-streak', cur(s.tonyGameStreak));
  setEl('tony-set-streak',  cur(s.tonySetStreak));
  setEl('tony-big-streak',  cur(s.tonyBigStreak));
  setEl('tony-game-streak-max', s.tonyGameStreakMax || '—');
  setEl('tony-set-streak-max',  s.tonySetStreakMax  || '—');
  setEl('tony-big-streak-max',  s.tonyBigStreakMax  || '—');
  setEl('tony-ppg',      s.tonyPpg);
  setEl('tony-avg-gps',  s.tonyAvgGPS);
  setEl('tony-avg-spb',  s.tonyAvgSPB);
  setEl('ian-game-streak', cur(s.ianGameStreak));
  setEl('ian-set-streak',  cur(s.ianSetStreak));
  setEl('ian-big-streak',  cur(s.ianBigStreak));
  setEl('ian-game-streak-max', s.ianGameStreakMax || '—');
  setEl('ian-set-streak-max',  s.ianSetStreakMax  || '—');
  setEl('ian-big-streak-max',  s.ianBigStreakMax  || '—');
  setEl('ian-ppg',       s.ianPpg);
  setEl('ian-avg-gps',   s.ianAvgGPS);
  setEl('ian-avg-spb',   s.ianAvgSPB);

  // ── Recent Sets ──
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

  renderCharts(s);
}

function renderCharts(s) {
  const BASE = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { labels: { color: '#94a3b8', font: { size: 10 } } } },
    scales: {
      x: { ticks: { color: '#64748b', font: { size: 9 }, maxTicksLimit: 8 }, grid: { color: '#1e293b' } },
      y: { ticks: { color: '#64748b', font: { size: 9 } }, grid: { color: '#1e293b' } }
    }
  };
  const PCT_Y = { ...BASE.scales.y, min: 0, max: 100, ticks: { ...BASE.scales.y.ticks, callback: v => v + '%' } };
  const CUM_Y = { ...BASE.scales.y, min: 0 };
  const NO_PT = { pointRadius: 0, pointHoverRadius: 3 };

  function line(canvasId, labels, datasets, yScale, varRef) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    if (varRef) varRef.destroy?.();
    if (!labels || labels.length === 0) {
      canvas.parentElement.innerHTML = '<div class="no-data">Not enough data</div>';
      return null;
    }
    return new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: { labels, datasets },
      options: { ...BASE, scales: { ...BASE.scales, y: yScale } }
    });
  }

  // Hex (#rrggbb) → rgba so green/blue fills are translucent and overlap is visible
  function hexToRgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  function ds(label, data, color, fill = false) {
    return { label, data, borderColor: color,
      backgroundColor: fill ? hexToRgba(color, 0.35) : 'transparent',
      tension: .3, fill, ...NO_PT };
  }

  if (!s) {
    // Destroy all
    [winRateChart, cumulativeChart, bigOneWRChart, bigOneCumChart,
     gameWRChart, gameCumChart, pointsWRChart, pointsCumChart].forEach(c => c?.destroy());
    winRateChart = cumulativeChart = bigOneWRChart = bigOneCumChart =
    gameWRChart = gameCumChart = pointsWRChart = pointsCumChart = null;
    return;
  }

  // ── Big One charts ──────────────────────────────────────────────────────────
  const boLabels = s.bigOneTrend.map(d => d.label);
  bigOneWRChart  = line('bigOneWRChart',  boLabels,
    [ds('Tony', s.bigOneTrend.map(d => d.tonyWR), '#22c55e', true),
     ds('Ian',  s.bigOneTrend.map(d => d.ianWR),  '#3b82f6', true)],
    PCT_Y, bigOneWRChart);
  bigOneCumChart = line('bigOneCumChart', boLabels,
    [ds('Tony', s.bigOneTrend.map(d => d.tonyCum), '#22c55e', true),
     ds('Ian',  s.bigOneTrend.map(d => d.ianCum),  '#3b82f6', true)],
    CUM_Y, bigOneCumChart);

  // ── Set charts ──────────────────────────────────────────────────────────────
  const stLabels = s.setTrend.map(d => d.label);
  winRateChart   = line('winRateChart',   stLabels,
    [ds('Tony', s.setTrend.map(d => d.tonyWR), '#22c55e', true),
     ds('Ian',  s.setTrend.map(d => d.ianWR),  '#3b82f6', true)],
    PCT_Y, winRateChart);
  cumulativeChart = line('cumulativeChart', stLabels,
    [ds('Tony', s.setTrend.map(d => d.tonyCum), '#22c55e', true),
     ds('Ian',  s.setTrend.map(d => d.ianCum),  '#3b82f6', true)],
    CUM_Y, cumulativeChart);

  // ── Game charts ─────────────────────────────────────────────────────────────
  const gLabels = s.gameTrend.map(d => d.label);
  gameWRChart    = line('gameWRChart',    gLabels,
    [ds('Tony', s.gameTrend.map(d => d.tonyWR), '#22c55e', true),
     ds('Ian',  s.gameTrend.map(d => d.ianWR),  '#3b82f6', true)],
    PCT_Y, gameWRChart);
  gameCumChart   = line('gameCumChart',   gLabels,
    [ds('Tony', s.gameTrend.map(d => d.tonyCum), '#22c55e', true),
     ds('Ian',  s.gameTrend.map(d => d.ianCum),  '#3b82f6', true)],
    CUM_Y, gameCumChart);

  // ── Points charts ───────────────────────────────────────────────────────────
  const pLabels = s.pointsTrend.map(d => d.label);
  pointsWRChart  = line('pointsWRChart',  pLabels,
    [ds('Tony', s.pointsTrend.map(d => d.tonyWR), '#22c55e', true),
     ds('Ian',  s.pointsTrend.map(d => d.ianWR),  '#3b82f6', true)],
    PCT_Y, pointsWRChart);
  pointsCumChart = line('pointsCumChart', pLabels,
    [ds('Tony', s.pointsTrend.map(d => d.tonyCum), '#22c55e', true),
     ds('Ian',  s.pointsTrend.map(d => d.ianCum),  '#3b82f6', true)],
    CUM_Y, pointsCumChart);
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

  // Group by Pacific calendar date
  const byDate = new Map();
  games.forEach((g, idx) => {
    const day = pacificDay(g.timestamp);
    if (!byDate.has(day)) byDate.set(day, []);
    byDate.get(day).push({ g, idx, clock: pacificClock(g.timestamp) });
  });

  const SVG_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>`;

  // Newest day first, whatever order the games are stored in
  const entries = [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  list.innerHTML = entries.map(([day, dayGames]) => {
    // Most recent game first within each day. Games saved together share a
    // timestamp, so the later-entered one counts as more recent.
    const newestFirst = [...dayGames].sort((a, b) => b.clock.localeCompare(a.clock) || b.idx - a.idx);
    const gamesHtml = newestFirst.map(({ g, idx }) => {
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

    const dateLabel = dayLabel(day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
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

// DESTRUCTIVE: overwrites every game on every synced device with the built-in
// starter set. Only ever needed to seed an empty app, so when real data exists
// it demands a typed confirmation and refuses to proceed without a cloud
// snapshot to roll back to. Fails closed — anything unexpected cancels.
async function loadSampleData() {
  if (games.length > 0) {
    const seedEnd = REAL_GAME_DATA[REAL_GAME_DATA.length - 1].timestamp.split('T')[0];
    const typed = prompt(
      `⚠️ DELETE ALL ${games.length} GAMES?\n\n` +
      `This erases the shared history on EVERY synced device and replaces it ` +
      `with the ${REAL_GAME_DATA.length}-game starter set (ending ${seedEnd}).\n\n` +
      `You almost certainly do not want this.\n\n` +
      `Type  REPLACE  to confirm:`
    );
    if (typed !== 'REPLACE') { showToast('Cancelled — nothing changed'); return; }

    showToast('Backing up first…');
    const safe = await cloud.snapshot(games, 'pre-reset');
    if (!safe) {
      alert('Could not save a backup to the cloud, so the reset was cancelled.\n\n' +
            'Nothing has changed. Reconnect and try again if you really meant to.');
      showToast('Cancelled — backup failed', true);
      return;
    }
  }
  games = JSON.parse(JSON.stringify(REAL_GAME_DATA));
  saveGames(games);
  showToast(`${games.length} starter games loaded`);
  renderStats();
}

// ── Utilities ─────────────────────────────────────────────────────────────────
function formatDate(iso) {
  const day = pacificDay(iso), today = pacificDay(new Date());
  if (day === today) {
    // Zone-less timestamps are already Pacific wall time: read and print as-is.
    const [d, timeZone] = hasZone(iso) ? [new Date(iso), PACIFIC] : [new Date(iso + 'Z'), 'UTC'];
    return 'Today ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone });
  }
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  if (day === yesterday) return 'Yesterday';
  return dayLabel(day, { month: 'short', day: 'numeric',
    year: day.slice(0, 4) !== today.slice(0, 4) ? 'numeric' : undefined });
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
cloud.init();   // connect live sync; remote data (if any) overrides local on arrival
