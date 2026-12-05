import { api } from './api.js';
import { launchConfetti, sfx } from './audio.js';
import { icons, teamPill } from './icons.js';

const store = {
  route: 'hub',
  hub: null,
  wordle: null,
  grid: null,
  path: null,
  trivia: null,
  titlerun: null,
  trSelectedCandidate: null,
  trSpinning: false,
  trSimShown: null,
  leaderboard: null,
  leaderboardScope: 'all',
  stats: null,
  archive: null,
  gridActiveCell: null,
  msOffset: 0,
  countdownBaseMs: 0,
  countdownSyncedAt: 0,
  lastWordleCount: 0,
};

const viewport = document.getElementById('app-viewport');

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(message, kind = 'info') {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 200ms ease';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

function syncCountdown(msUntilReset) {
  if (typeof msUntilReset !== 'number') return;
  store.countdownBaseMs = msUntilReset;
  store.countdownSyncedAt = Date.now();
}

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

setInterval(() => {
  const el = document.getElementById('hud-countdown');
  if (!el || !store.countdownSyncedAt) return;
  const elapsed = Date.now() - store.countdownSyncedAt;
  el.textContent = formatCountdown(store.countdownBaseMs - elapsed);
}, 1000);

function handleEnvelope(data) {
  if (data.msUntilReset !== undefined) syncCountdown(data.msUntilReset);
  if (data.user && store.hub) store.hub.user = data.user;
  if (data.quests && store.hub) store.hub.quests = data.quests;
  if (data.rewards) {
    const parts = [];
    if (data.rewards.dp) parts.push(`+${data.rewards.dp} DP`);
    if (data.rewards.coins) parts.push(`+${data.rewards.coins} CR`);
    if (data.rewards.xp) parts.push(`+${data.rewards.xp} XP`);
    if (parts.length) toast(parts.join(' · '), 'gold');
  }
  if (data.sweep) {
    sfx.roar();
    launchConfetti();
    toast('Daily Sweep complete — +500 DP & +150 CR bonus banked', 'gold');
  } else if (data.notice) {
    toast(data.notice, 'success');
  }
  updateHUD();
}

function updateHUD() {
  const user = store.hub?.user;
  if (!user) return;

  document.getElementById('hud-level').textContent = `Lv.${user.level} · ${user.title}`;
  document.getElementById('hud-xp-text').textContent = `${user.xpIntoLevel}/${user.xpForLevel}`;
  const pct = Math.min(100, Math.round((user.xpIntoLevel / Math.max(1, user.xpForLevel)) * 100));
  document.getElementById('hud-xp-fill').style.width = `${pct}%`;
  document.getElementById('hud-streak').textContent = `${user.streak}d`;
  document.getElementById('hud-dp').textContent = user.dp.toLocaleString();
  document.getElementById('hud-coins').textContent = user.coins.toLocaleString();

  const accBtn = document.getElementById('btn-account');
  accBtn.innerHTML = `${icons.user(15)}<span>${esc(user.handle)}${user.isGuest ? ' (Guest)' : ''}</span>`;

  const modes = ['wordle', 'grid', 'path', 'trivia'];
  const summary = store.hub?.summary || {};
  const doneCount = modes.filter((m) => summary[m]?.finished).length;
  document.getElementById('hud-sweep-count').textContent = `${doneCount}/4`;
  document.getElementById('hud-sweep-pips').innerHTML = modes
    .map((m) => `<span class="sweep-pip ${summary[m]?.finished ? 'done' : ''}" title="${m}"></span>`)
    .join('');

  const claimable = (store.hub?.quests || []).filter((q) => q.ready && !q.claimed).length;
  const chalBtn = document.querySelector('[data-route="challenges"]');
  if (chalBtn) {
    chalBtn.innerHTML = `${icons.bolt(15)}<span>Quests</span>${
      claimable > 0 ? `<span class="nav-badge">${claimable}</span>` : ''
    }`;
  }
}

function initStaticChrome() {
  document.getElementById('brand-crest').innerHTML = icons.stumps(24);
  document.getElementById('hud-streak-icon').innerHTML = icons.flame(16);
  document.getElementById('grid-modal-close').innerHTML = icons.x(18);

  const navConfig = {
    hub: [icons.hub(15), 'Hub'],
    challenges: [icons.bolt(15), 'Quests'],
    leaderboard: [icons.trophy(15), 'Standings'],
    archive: [icons.chart(15), 'Stats & Archive'],
    wordle: [icons.wordle(15), 'Wordle'],
    grid: [icons.grid(15), '3×3 Grid'],
    path: [icons.path(15), 'Path'],
    trivia: [icons.trivia(15), 'Trivia'],
    titlerun: [icons.titlerun(15), 'Title Run'],
  };

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const route = btn.dataset.route;
    const [ic, label] = navConfig[route] || ['', route];
    btn.innerHTML = `${ic}<span>${label}</span>`;
    btn.addEventListener('click', () => navigate(route));
  });

  document.getElementById('brand-home').addEventListener('click', () => navigate('hub'));

  const soundBtn = document.getElementById('btn-sound');
  const renderSound = () => {
    soundBtn.innerHTML = sfx.enabled ? icons.soundOn(18) : icons.soundOff(18);
  };
  renderSound();
  soundBtn.addEventListener('click', () => {
    const on = sfx.toggle();
    renderSound();
    toast(on ? 'Broadcast audio on' : 'Broadcast audio muted');
  });

  document.getElementById('btn-account').addEventListener('click', openAccountModal);
  document.getElementById('grid-modal-close').addEventListener('click', closeGridModal);
  document.getElementById('grid-modal').addEventListener('click', (e) => {
    if (e.target.id === 'grid-modal') closeGridModal();
  });
  document.getElementById('account-modal').addEventListener('click', (e) => {
    if (e.target.id === 'account-modal') closeAccountModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeGridModal();
      closeAccountModal();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === '/') {
      const search = viewport.querySelector('.search-input:not(:disabled)');
      if (search) {
        e.preventDefault();
        search.focus();
      }
      return;
    }

    if (store.route === 'trivia' && store.trivia?.status === 'playing') {
      const map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      const choice = map[e.key.toLowerCase()];
      if (choice !== undefined) {
        viewport.querySelector(`[data-choice="${choice}"]`)?.click();
      }
    }

    if (store.route === 'grid' && store.grid?.status === 'playing' && e.key >= '1' && e.key <= '9') {
      const cellIdx = Number(e.key) - 1;
      viewport.querySelector(`[data-cell="${cellIdx}"]`)?.click();
    }
  });
}

// ---------------------------------------------------------------------------
// Reusable Player Search Autocomplete
// ---------------------------------------------------------------------------
function mountPlayerSearch(container, { placeholder = 'Search IPL cricketer...', disabled = false, onSelect }) {
  container.innerHTML = `
    <div class="search-wrap">
      <div class="search-input-row">
        <span class="search-icon">${icons.search(17)}</span>
        <input type="text" class="search-input" placeholder="${esc(placeholder)}" ${disabled ? 'disabled' : ''} autocomplete="off" />
      </div>
      <div class="search-dropdown" style="display:none;"></div>
    </div>
  `;

  const input = container.querySelector('.search-input');
  const dropdown = container.querySelector('.search-dropdown');
  let timer = null;
  let results = [];
  let activeIdx = -1;

  function renderResults() {
    if (!results.length) {
      dropdown.style.display = 'none';
      return;
    }
    dropdown.style.display = 'block';
    dropdown.innerHTML = results
      .map(
        (p, idx) => `
        <button type="button" class="search-option ${idx === activeIdx ? 'highlighted' : ''}" data-idx="${idx}">
          <div>
            <div style="font-weight:700;">${esc(p.name)}</div>
            <div style="font-size:0.78rem;color:var(--ink-3);">${esc(p.country)} · ${esc(p.role)} · Debut ${p.debut}</div>
          </div>
          ${teamPill(p.team)}
        </button>
      `,
      )
      .join('');

    dropdown.querySelectorAll('.search-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = results[Number(btn.dataset.idx)];
        if (picked) {
          dropdown.style.display = 'none';
          input.value = '';
          onSelect(picked);
        }
      });
    });
  }

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(timer);
    if (q.length < 2) {
      results = [];
      renderResults();
      return;
    }
    timer = setTimeout(async () => {
      try {
        const data = await api.searchPlayers(q);
        results = data.players || [];
        activeIdx = results.length ? 0 : -1;
        renderResults();
      } catch {
        results = [];
        renderResults();
      }
    }, 120);
  });

  input.addEventListener('keydown', (e) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % results.length;
      renderResults();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + results.length) % results.length;
      renderResults();
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      const picked = results[activeIdx];
      dropdown.style.display = 'none';
      input.value = '';
      onSelect(picked);
    }
  });

  return input;
}

// ---------------------------------------------------------------------------
// Router & View Loaders
// ---------------------------------------------------------------------------
async function navigate(route) {
  sfx.click();
  store.route = route;
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });

  viewport.innerHTML = `<div class="panel" style="padding:32px;text-align:center;color:var(--ink-2);">Loading ${esc(route)}...</div>`;

  try {
    if (route === 'hub') {
      store.hub = await api.hub();
      syncCountdown(store.hub.msUntilReset);
      updateHUD();
      renderHub();
    } else if (route === 'wordle') {
      const data = await api.wordle();
      store.wordle = data.state;
      store.lastWordleCount = data.state.guesses.length;
      handleEnvelope(data);
      renderWordle();
    } else if (route === 'grid') {
      const data = await api.grid();
      store.grid = data.state;
      handleEnvelope(data);
      renderGrid();
    } else if (route === 'path') {
      const data = await api.path();
      store.path = data.state;
      handleEnvelope(data);
      renderPath();
    } else if (route === 'trivia') {
      const data = await api.trivia();
      store.trivia = data.state;
      handleEnvelope(data);
      renderTrivia();
    } else if (route === 'titlerun') {
      const data = await api.titlerun();
      store.titlerun = data.state;
      handleEnvelope(data);
      renderTitleRun();
    } else if (route === 'challenges') {
      store.hub = await api.hub();
      updateHUD();
      renderChallenges();
    } else if (route === 'leaderboard') {
      store.leaderboard = await api.leaderboard(store.leaderboardScope);
      renderLeaderboard();
    } else if (route === 'archive') {
      const [statsData, archiveData] = await Promise.all([api.stats(), api.archiveSeasons()]);
      store.stats = statsData;
      store.archive = archiveData;
      renderArchive();
    }
  } catch (err) {
    viewport.innerHTML = `
      <div class="panel" style="padding:32px;">
        <h2 class="display" style="margin:0 0 8px;">Could not load view</h2>
        <p style="color:var(--ink-2);margin:0 0 16px;">${esc(err.message)}</p>
        <button class="btn btn-primary" type="button" id="retry-nav">Retry</button>
      </div>
    `;
    document.getElementById('retry-nav')?.addEventListener('click', () => navigate(route));
  }
}

// ---------------------------------------------------------------------------
// 1. HUB VIEW
// ---------------------------------------------------------------------------
function statusBadge(info) {
  if (!info || info.status === 'unplayed') return '<span class="status-chip">Unplayed</span>';
  if (info.status === 'won') return `<span class="status-chip won">${icons.check(12)} Solved</span>`;
  if (info.status === 'lost') return `<span class="status-chip lost">${icons.x(12)} Missed</span>`;
  if (info.finished) return `<span class="status-chip won">${icons.check(12)} Complete</span>`;
  return '<span class="status-chip active">In Progress</span>';
}

function renderHub() {
  const hub = store.hub;
  const modes = [
    {
      key: 'wordle',
      title: 'IPL Player Wordle',
      desc: 'Deduce the mystery IPL cricketer in 6 guesses across nation, role, franchise, debut, titles, and caps.',
      icon: icons.wordle(20),
      reward: '150+ DP',
      featured: true,
    },
    {
      key: 'grid',
      title: '3×3 Immaculate Grid',
      desc: 'Name 9 distinct IPL players matching each franchise and milestone intersection.',
      icon: icons.grid(20),
      reward: '220 DP',
    },
    {
      key: 'path',
      title: 'Franchise Path',
      desc: 'Decode a player’s chronological franchise stints from 2008 to 2026.',
      icon: icons.path(20),
      reward: '160 DP',
    },
    {
      key: 'trivia',
      title: 'Daily Dugout Trivia',
      desc: '10 rapid-fire questions with streak multipliers across IPL records and finals.',
      icon: icons.trivia(20),
      reward: 'Up to 525 DP',
    },
    {
      key: 'titlerun',
      title: 'Title Run Dynasty',
      desc: 'Spin the era reel, draft 5 championship cores, and simulate a 14-match IPL season.',
      icon: icons.titlerun(20),
      reward: '300 DP',
    },
  ];

  const nextUnfinished = ['wordle', 'grid', 'path', 'trivia'].find((m) => !hub.summary[m]?.finished) || 'titlerun';

  viewport.innerHTML = `
    <section class="hub-hero">
      <div>
        <h1 class="hub-headline">Daily IPL Matchday #${hub.dayNumber}</h1>
        <p class="hub-lead">
          Four deterministic daily puzzles synced to IST midnight, plus an infinite Title Run franchise simulator.
          Complete all four dailies to bank the +500 DP Daily Sweep bonus.
        </p>
        <div class="hub-actions">
          <button class="btn btn-primary" type="button" id="hub-play-next">Play Next Daily</button>
          <button class="btn" type="button" id="hub-open-quests">Daily Quests</button>
          <button class="btn btn-ghost" type="button" id="hub-open-standings">Standings</button>
        </div>
      </div>

      <div class="scoreboard-box">
        <div class="scoreboard-row">
          <span class="scoreboard-key">IST Calendar Day</span>
          <span class="scoreboard-val">${esc(hub.day)}</span>
        </div>
        <div class="scoreboard-row">
          <span class="scoreboard-key">Daily Sweep</span>
          <span class="scoreboard-val" style="color:var(--accent);">${hub.completedCount} / 4</span>
        </div>
        <div class="scoreboard-row">
          <span class="scoreboard-key">Verified Roster</span>
          <span class="scoreboard-val">${hub.rosterSize} Cricketers</span>
        </div>
        <div class="scoreboard-row">
          <span class="scoreboard-key">Best Streak</span>
          <span class="scoreboard-val">${hub.user.bestStreak} days</span>
        </div>
      </div>
    </section>

    <section class="modes-grid">
      ${modes
        .map((m) => {
          const info = m.key === 'titlerun' ? null : hub.summary[m.key];
          return `
            <button type="button" class="mode-card ${m.featured ? 'featured' : ''}" data-open-mode="${m.key}">
              <div>
                <div class="mode-card-top">
                  <div style="display:flex;align-items:center;gap:12px;">
                    <div class="mode-icon-box">${m.icon}</div>
                    <div>
                      <h2 class="mode-title">${m.title}</h2>
                      <div class="mono" style="font-size:0.75rem;color:var(--accent);font-weight:700;">${m.reward}</div>
                    </div>
                  </div>
                  ${m.key === 'titlerun' ? '<span class="status-chip active">Replayable</span>' : statusBadge(info)}
                </div>
                <p class="mode-desc">${m.desc}</p>
              </div>
              ${m.featured ? '<span class="btn btn-primary" style="pointer-events:none;">Enter Pitch</span>' : ''}
            </button>
          `;
        })
        .join('')}
    </section>

    <section class="panel" style="padding:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <h2 class="display" style="margin:0;font-size:1.45rem;">7-Day Form Guide</h2>
        <span class="mono" style="font-size:0.78rem;color:var(--ink-3);">Modes finished per IST day</span>
      </div>
      <div class="history-strip">
        ${hub.history
          .map(
            (d) => `
          <div class="history-day ${d.completed >= 4 ? 'full' : ''}">
            <div class="history-day-count">${d.completed}/4</div>
            <div class="history-day-label">${esc(d.day.slice(5))}</div>
          </div>
        `,
          )
          .join('')}
      </div>
    </section>
  `;

  document.getElementById('hub-play-next').addEventListener('click', () => navigate(nextUnfinished));
  document.getElementById('hub-open-quests').addEventListener('click', () => navigate('challenges'));
  document.getElementById('hub-open-standings').addEventListener('click', () => navigate('leaderboard'));
  viewport.querySelectorAll('[data-open-mode]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.openMode));
  });
}

// ---------------------------------------------------------------------------
// 2. WORDLE VIEW
// ---------------------------------------------------------------------------
function renderClueTile(label, clue, isDir = false) {
  const cls = clue.state === 'exact' ? 'tile-exact' : clue.state === 'close' ? 'tile-close' : 'tile-miss';
  const arrow =
    isDir && clue.dir === 'up'
      ? `<span class="tile-sub" style="display:inline-flex;align-items:center;gap:2px;">${icons.arrowUp(12)} Higher</span>`
      : isDir && clue.dir === 'down'
        ? `<span class="tile-sub" style="display:inline-flex;align-items:center;gap:2px;">${icons.arrowDown(12)} Lower</span>`
        : '';
  return `<div class="wordle-tile ${cls}"><span>${esc(label)}</span>${arrow}</div>`;
}

function buildWordleDeduction(w) {
  const confirmed = {};
  const ruledOut = new Set();
  for (const g of w.guesses) {
    const { player: p, clue: c } = g;
    if (c.nation.state === 'exact') confirmed.Nation = p.country;
    else ruledOut.add(p.country);
    if (c.role.state === 'exact') confirmed.Role = p.role;
    if (c.team.state === 'exact') confirmed.Team = p.team;
    else if (c.team.state === 'miss') ruledOut.add(p.team);
    if (c.debut.state === 'exact') confirmed.Debut = String(p.debut);
    if (c.titles.state === 'exact') confirmed.Titles = String(p.titles);
  }
  for (const h of w.hints || []) {
    confirmed[h.label] = h.value;
  }
  return { confirmed: Object.entries(confirmed), ruledOut: [...ruledOut].slice(0, 8) };
}

function renderWordle() {
  const w = store.wordle;
  const ended = w.status !== 'playing';
  const deduction = buildWordleDeduction(w);

  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">IPL Player Wordle ${w.round > 1 ? `<span class="status-chip active" style="vertical-align:middle;margin-left:8px;">Round #${w.round}</span>` : ''}</h1>
        <p class="page-subtitle">Guess the mystery cricketer in ${w.maxGuesses} tries. Press / to search. Green is exact; amber is close or former franchise.</p>
      </div>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <div class="mono" style="font-size:0.9rem;color:var(--ink-2);">
          Attempts left: <strong style="color:var(--accent);">${w.attemptsLeft}/${w.maxGuesses}</strong>
        </div>
        ${
          !ended
            ? `<button class="btn" type="button" id="wordle-hint-btn">Scout Hint (30 CR)</button>`
            : ''
        }
      </div>
    </div>

    <div class="panel" style="padding:20px;">
      <div id="wordle-search-slot"></div>

      ${
        deduction.confirmed.length || deduction.ruledOut.length
          ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;align-items:center;">
               ${deduction.confirmed
                 .map(([k, v]) => `<span class="status-chip won">${esc(k)}: ${esc(v)}</span>`)
                 .join('')}
               ${deduction.ruledOut
                 .map((v) => `<span class="status-chip">Not ${esc(v)}</span>`)
                 .join('')}
             </div>`
          : ''
      }

      ${
        ended
          ? `
        <div style="margin-top:16px;padding:16px;border-radius:var(--radius);border:1px solid ${
          w.status === 'won' ? 'var(--exact-edge)' : 'var(--danger)'
        };background:${w.status === 'won' ? 'rgba(22,163,74,0.12)' : 'var(--danger-soft)'};display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div>
            <div class="display" style="font-size:1.5rem;">${
              w.status === 'won' ? `Solved in ${w.guesses.length}/${w.maxGuesses}` : `Out of guesses — ${esc(w.target?.name)}`
            }</div>
            <div style="font-size:0.88rem;color:var(--ink-2);">
              ${esc(w.target?.name)} · ${esc(w.target?.country)} · ${esc(w.target?.role)} · ${esc(w.target?.team)} · ${w.target?.matches} caps
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn" type="button" id="wordle-share">${icons.share(15)} Share Result</button>
            <button class="btn btn-primary" type="button" id="wordle-new">${icons.refresh(15)} Play New Game</button>
          </div>
        </div>
      `
          : ''
      }

      <div class="wordle-board">
        <div class="wordle-head">
          <span>Player</span>
          <span>Nation</span>
          <span>Role</span>
          <span>Team</span>
          <span>Debut</span>
          <span>Titles</span>
          <span>Matches</span>
        </div>
        ${
          w.guesses.length === 0
            ? `<div style="padding:28px;text-align:center;color:var(--ink-3);border:1px dashed var(--line);border-radius:var(--radius);">Search for any IPL cricketer above to start your innings.</div>`
            : w.guesses
                .map((g, idx) => {
                  const isNew = idx === w.guesses.length - 1 && w.guesses.length > store.lastWordleCount;
                  const p = g.player;
                  const c = g.clue;
                  return `
                  <div class="wordle-row ${isNew ? 'is-new' : ''}">
                    <div class="wordle-name-cell">
                      <div style="font-weight:700;font-size:0.92rem;">${esc(p.name)}</div>
                      <div style="font-size:0.75rem;color:var(--ink-3);">${esc(p.role)}</div>
                    </div>
                    ${renderClueTile(p.country, c.nation)}
                    ${renderClueTile(p.role, c.role)}
                    ${renderClueTile(p.team, c.team)}
                    ${renderClueTile(String(p.debut), c.debut, true)}
                    ${renderClueTile(String(p.titles), c.titles, true)}
                    ${renderClueTile(String(p.matches), c.matches, true)}
                  </div>
                `;
                })
                .join('')
        }
      </div>
    </div>
  `;

  store.lastWordleCount = w.guesses.length;

  mountPlayerSearch(document.getElementById('wordle-search-slot'), {
    placeholder: ended ? 'Today’s Wordle is complete' : 'Type an IPL player name (e.g. Virat Kohli)...',
    disabled: ended,
    onSelect: async (player) => {
      try {
        const res = await api.wordleGuess(player.id);
        store.wordle = res.state;
        handleEnvelope(res);
        if (res.result?.correct) {
          sfx.roar();
          launchConfetti();
        } else if (res.state.status === 'lost') {
          sfx.error();
        } else {
          sfx.click();
        }
        renderWordle();
      } catch (err) {
        sfx.error();
        toast(err.message, 'error');
      }
    },
  });

  document.getElementById('wordle-hint-btn')?.addEventListener('click', async () => {
    try {
      const res = await api.wordleHint();
      store.wordle = res.state;
      handleEnvelope(res);
      sfx.success();
      renderWordle();
    } catch (err) {
      sfx.error();
      toast(err.message, 'error');
    }
  });

  document.getElementById('wordle-new')?.addEventListener('click', async () => {
    try {
      const res = await api.wordleNew();
      store.wordle = res.state;
      store.lastWordleCount = 0;
      handleEnvelope(res);
      sfx.click();
      renderWordle();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('wordle-share')?.addEventListener('click', () => {
    const emojiRow = (c) =>
      ['nation', 'role', 'team', 'debut', 'titles', 'matches']
        .map((k) => (c[k].state === 'exact' ? '🟩' : c[k].state === 'close' ? '🟨' : '⬛'))
        .join('');
    const text = `DUGOUTDLE Wordle (${w.day}) ${w.status === 'won' ? w.guesses.length : 'X'}/${w.maxGuesses}\n` +
      w.guesses.map((g) => emojiRow(g.clue)).join('\n');
    navigator.clipboard?.writeText(text);
    toast('Match summary copied to clipboard', 'success');
  });
}

// ---------------------------------------------------------------------------
// 3. 3x3 GRID VIEW
// ---------------------------------------------------------------------------
function openGridModal(index) {
  const g = store.grid;
  const r = Math.floor(index / 3);
  const c = index % 3;
  store.gridActiveCell = index;
  document.getElementById('grid-modal-criteria').textContent = `${g.rows[r]} × ${g.cols[c]}`;
  document.getElementById('grid-modal').classList.remove('hidden');

  const input = mountPlayerSearch(document.getElementById('grid-modal-search'), {
    placeholder: 'Search player for this square...',
    onSelect: async (player) => {
      closeGridModal();
      try {
        const res = await api.gridCell(index, player.id);
        store.grid = res.state;
        handleEnvelope(res);
        if (res.result?.valid) {
          sfx.success();
          if (res.state.status === 'won') launchConfetti();
        } else {
          sfx.error();
          toast(`${player.name} does not match both criteria`, 'error');
        }
        renderGrid();
      } catch (err) {
        sfx.error();
        toast(err.message, 'error');
      }
    },
  });
  setTimeout(() => input.focus(), 40);
}

function closeGridModal() {
  document.getElementById('grid-modal').classList.add('hidden');
  store.gridActiveCell = null;
}

function renderGrid() {
  const g = store.grid;
  const ended = g.status !== 'playing';

  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">3×3 Immaculate Grid ${g.round > 1 ? `<span class="status-chip active" style="vertical-align:middle;margin-left:8px;">Round #${g.round}</span>` : ''}</h1>
        <p class="page-subtitle">Fill all 9 intersections with 9 distinct IPL cricketers. Press 1–9 to pick a square.</p>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <div class="mono" style="font-size:0.9rem;">
          Lives: <strong style="color:var(--accent);">${g.lives}/${g.maxLives}</strong> · Filled: <strong>${g.filled}/9</strong>
          ${g.immaculateScore !== null ? ` · Avg Rarity: <strong style="color:var(--sky);">${g.immaculateScore}%</strong>` : ''}
        </div>
        ${
          !ended && g.lives < g.maxLives
            ? `<button class="btn" type="button" id="grid-life-btn">+1 Life (40 CR)</button>`
            : ''
        }
        ${
          !ended
            ? `<button class="btn btn-ghost" type="button" id="grid-reveal-btn">Reveal Answers</button>`
            : `<button class="btn" type="button" id="grid-share-btn">${icons.share(15)} Share Grid</button>
               <button class="btn btn-primary" type="button" id="grid-new-btn">${icons.refresh(15)} Play New Game</button>`
        }
      </div>
    </div>

    <div class="panel" style="padding:20px;">
      <div class="grid-matrix">
        <div class="grid-corner">
          <strong style="color:var(--accent);">IPL</strong>
          <span>3×3</span>
        </div>
        ${g.cols.map((col) => `<div class="grid-axis">${esc(col)}</div>`).join('')}
        ${g.rows
          .map((row, r) => {
            const cellsHtml = [0, 1, 2]
              .map((c) => {
                const idx = r * 3 + c;
                const cell = g.cells[idx];
                if (cell) {
                  const cls = cell.auto ? 'revealed' : 'filled';
                  return `
                    <div class="grid-cell ${cls}">
                      <div style="font-weight:700;font-size:0.86rem;line-height:1.2;">${esc(cell.player.name)}</div>
                      ${teamPill(cell.player.team)}
                      ${cell.rarity !== null && cell.rarity !== undefined ? `<span class="mono" style="font-size:0.7rem;color:var(--ink-2);">${cell.rarity}% pick</span>` : ''}
                    </div>
                  `;
                }
                return `
                  <button type="button" class="grid-cell" data-cell="${idx}" ${ended ? 'disabled' : ''}>
                    <span style="color:var(--ink-3);font-size:0.8rem;font-weight:600;">${ended ? 'Empty' : `Square ${idx + 1}`}</span>
                  </button>
                `;
              })
              .join('');
            return `<div class="grid-axis">${esc(row)}</div>${cellsHtml}`;
          })
          .join('')}
      </div>
    </div>
  `;

  viewport.querySelectorAll('[data-cell]').forEach((btn) => {
    btn.addEventListener('click', () => openGridModal(Number(btn.dataset.cell)));
  });

  document.getElementById('grid-life-btn')?.addEventListener('click', async () => {
    try {
      const res = await api.gridLife();
      store.grid = res.state;
      handleEnvelope(res);
      sfx.success();
      renderGrid();
    } catch (err) {
      sfx.error();
      toast(err.message, 'error');
    }
  });

  document.getElementById('grid-reveal-btn')?.addEventListener('click', async () => {
    try {
      const res = await api.gridReveal();
      store.grid = res.state;
      handleEnvelope(res);
      renderGrid();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('grid-new-btn')?.addEventListener('click', async () => {
    try {
      const res = await api.gridNew();
      store.grid = res.state;
      handleEnvelope(res);
      sfx.click();
      renderGrid();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('grid-share-btn')?.addEventListener('click', () => {
    const rows = [0, 1, 2].map((r) =>
      [0, 1, 2]
        .map((c) => {
          const cell = g.cells[r * 3 + c];
          return cell && !cell.auto ? '🟩' : '⬛';
        })
        .join(''),
    );
    navigator.clipboard?.writeText(`DUGOUTDLE 3×3 Grid (${g.day}) ${g.filled}/9\n${rows.join('\n')}`);
    toast('Grid summary copied to clipboard', 'success');
  });
}

// ---------------------------------------------------------------------------
// 4. FRANCHISE PATH VIEW
// ---------------------------------------------------------------------------
function renderPath() {
  const p = store.path;
  const ended = p.status !== 'playing';

  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Franchise Path ${p.round > 1 ? `<span class="status-chip active" style="vertical-align:middle;margin-left:8px;">Round #${p.round}</span>` : ''}</h1>
        <p class="page-subtitle">Identify the IPL cricketer from their career franchise timeline. Each miss reveals another stint.</p>
      </div>
      <div class="mono" style="font-size:0.9rem;">
        Misses: <strong style="color:var(--accent);">${p.misses.length}/${p.maxMisses}</strong>
      </div>
    </div>

    <div class="panel" style="padding:24px;">
      <div class="path-timeline">
        ${p.stints.map((s) => `<div class="path-node">${esc(s)}</div>`).join('')}
        ${Array.from({ length: p.hidden }, () => `<div class="path-node locked">Locked Stint</div>`).join('')}
      </div>

      ${
        p.clue
          ? `<div style="margin-bottom:16px;padding:10px 14px;border-radius:var(--radius);background:var(--accent-soft);border:1px solid var(--accent);font-size:0.88rem;">
               <strong>Scout Clue:</strong> ${esc(p.clue.country)} · ${esc(p.clue.role)}
             </div>`
          : ''
      }

      <div id="path-search-slot"></div>

      ${
        ended
          ? `
        <div style="margin-top:16px;padding:16px;border-radius:var(--radius);border:1px solid ${
          p.status === 'won' ? 'var(--exact-edge)' : 'var(--danger)'
        };background:${p.status === 'won' ? 'rgba(22,163,74,0.12)' : 'var(--danger-soft)'};display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div>
            <div class="display" style="font-size:1.5rem;">${p.status === 'won' ? 'Timeline Decoded' : 'Out of Tries'}</div>
            <div style="color:var(--ink-2);font-size:0.9rem;">Answer: <strong>${esc(p.target?.name)}</strong> (${esc(p.target?.country)}, ${esc(p.target?.role)})</div>
          </div>
          <button class="btn btn-primary" type="button" id="path-new-btn">${icons.refresh(15)} Play New Game</button>
        </div>
      `
          : ''
      }
    </div>
  `;

  document.getElementById('path-new-btn')?.addEventListener('click', async () => {
    try {
      const res = await api.pathNew();
      store.path = res.state;
      handleEnvelope(res);
      sfx.click();
      renderPath();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  mountPlayerSearch(document.getElementById('path-search-slot'), {
    placeholder: ended ? 'Today’s Franchise Path is complete' : 'Name the cricketer...',
    disabled: ended,
    onSelect: async (player) => {
      try {
        const res = await api.pathGuess(player.id);
        store.path = res.state;
        handleEnvelope(res);
        if (res.result?.correct) {
          sfx.roar();
          launchConfetti();
        } else {
          sfx.error();
          toast(`${player.name} is not today’s path player`, 'error');
        }
        renderPath();
      } catch (err) {
        toast(err.message, 'error');
      }
    },
  });
}

// ---------------------------------------------------------------------------
// 5. TRIVIA VIEW
// ---------------------------------------------------------------------------
function renderTrivia() {
  const t = store.trivia;
  const done = t.status !== 'playing';
  const currentQ = t.questions[t.index];
  const lastAns = t.answers[t.answers.length - 1];

  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Daily Dugout Trivia ${t.round > 1 ? `<span class="status-chip active" style="vertical-align:middle;margin-left:8px;">Round #${t.round}</span>` : ''}</h1>
        <p class="page-subtitle">10 IPL questions with streak multipliers. Answer accurately to climb the daily DP board.</p>
      </div>
      <div class="mono" style="font-size:0.9rem;">
        Score: <strong style="color:var(--accent);">${t.score}</strong> · Streak: <strong>${t.streak}</strong>
      </div>
    </div>

    <div class="panel" style="padding:24px;">
      ${
        done
          ? `
        <div style="text-align:center;padding:16px 0 24px;">
          <h2 class="display" style="margin:0 0 8px;font-size:2.2rem;">Innings Complete — ${t.score} pts</h2>
          <p style="color:var(--ink-2);margin:0 0 18px;">Best streak: ${t.bestStreak} · Correct: ${t.answers.filter((a) => a.correct).length}/${t.total}</p>
          <button class="btn btn-primary" type="button" id="trivia-new-btn">${icons.refresh(15)} Play New Game</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${t.questions
            .map((q, idx) => {
              const ans = t.answers[idx];
              return `
              <div style="padding:14px;border-radius:var(--radius);background:var(--base);border:1px solid ${
                ans?.correct ? 'var(--exact-edge)' : 'var(--danger)'
              };">
                <div style="font-weight:700;margin-bottom:4px;">${idx + 1}. ${esc(q.q)}</div>
                <div style="font-size:0.85rem;color:var(--ink-2);">Answer: <strong>${esc(q.options[ans.answerIndex])}</strong> · ${esc(ans.explanation)}</div>
              </div>
            `;
            })
            .join('')}
        </div>
      `
          : `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <span class="mono" style="font-size:0.8rem;color:var(--sky);font-weight:700;">Question ${t.index + 1} of ${t.total} · ${esc(currentQ.category)}</span>
        </div>
        <h2 style="margin:0;font-size:1.3rem;line-height:1.35;">${esc(currentQ.q)}</h2>
        <div class="trivia-options">
          ${currentQ.options
            .map(
              (opt, optIdx) => `
            <button type="button" class="trivia-option" data-choice="${optIdx}">
              <span class="option-key">${String.fromCharCode(65 + optIdx)}</span>
              <span>${esc(opt)}</span>
            </button>
          `,
            )
            .join('')}
        </div>
        ${
          lastAns
            ? `<div style="margin-top:16px;padding:12px 14px;border-radius:var(--radius);background:var(--base);border:1px solid var(--line);font-size:0.86rem;color:var(--ink-2);">
                 Previous: <strong style="color:${lastAns.correct ? 'var(--exact-edge)' : '#FCA5A5'};">${lastAns.correct ? 'Correct' : 'Missed'}</strong> — ${esc(lastAns.explanation)}
               </div>`
            : ''
        }
      `
      }
    </div>
  `;

  document.getElementById('trivia-new-btn')?.addEventListener('click', async () => {
    try {
      const res = await api.triviaNew();
      store.trivia = res.state;
      handleEnvelope(res);
      sfx.click();
      renderTrivia();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  viewport.querySelectorAll('[data-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api.triviaAnswer(t.index, Number(btn.dataset.choice));
        store.trivia = res.state;
        handleEnvelope(res);
        if (res.result?.correct) sfx.success();
        else sfx.error();
        if (res.result?.done) launchConfetti();
        renderTrivia();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}

// ---------------------------------------------------------------------------
// 6. TITLE RUN VIEW (Team-Year Reel + 11-Player XI + Live Season Ticker)
// ---------------------------------------------------------------------------
function renderTitleRun() {
  const tr = store.titlerun;
  const allFilled = tr.slots.every((s) => s.card !== null);
  const filledCount = tr.slots.filter((s) => s.card !== null).length;
  const m = tr.metrics || { baseOvr: 0, fitBonus: 0, chemistryBonus: 0, captainBonus: 0, totalOvr: 0, chemistryPairs: [], fitCount: 0 };

  const candidates = tr.current?.candidates || [];
  if (candidates.length && !candidates.some((c) => c.playerId === store.trSelectedCandidate)) {
    store.trSelectedCandidate = candidates[0].playerId;
  }
  const activeCandidate = candidates.find((c) => c.playerId === store.trSelectedCandidate) || candidates[0] || null;

  const totalMatches = tr.results?.log?.length || 0;
  const shownCount = store.trSimShown === null ? totalMatches : Math.min(totalMatches, store.trSimShown);
  const simAnimating = Boolean(tr.results && store.trSimShown !== null && store.trSimShown < totalMatches);
  const visibleLog = tr.results ? tr.results.log.slice(0, shownCount) : [];
  const liveWins = visibleLog.filter((x) => x.won).length;
  const liveLosses = visibleLog.length - liveWins;

  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Title Run Dynasty</h1>
        <p class="page-subtitle">Spin the reel to land on an IPL franchise & season, pick a player from that squad, and build a 14-0 Playing XI.</p>
      </div>
      <button class="btn btn-ghost" type="button" id="tr-reset">${icons.refresh(15)} New XI Draft</button>
    </div>

    <div class="titlerun-layout">
      <div class="panel" style="padding:20px;display:flex;flex-direction:column;gap:14px;align-self:start;">
        <div class="era-reel" id="tr-reel-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span class="mono" style="font-size:0.75rem;color:var(--ink-3);">Franchise & Season Reel</span>
            ${
              tr.current && !store.trSpinning
                ? `<span class="status-chip ${tr.current.champion ? 'won' : ''}">${tr.current.champion ? 'Champion Season' : 'Contender'}</span>`
                : ''
            }
          </div>
          ${
            store.trSpinning
              ? `
            <div class="display" id="tr-spin-label" style="font-size:2.4rem;color:var(--accent);padding:18px 0;">SPINNING...</div>
          `
              : tr.current
                ? `
              <div style="display:flex;justify-content:center;align-items:center;gap:8px;margin-bottom:6px;">
                ${teamPill(tr.current.team)}
                <span class="mono" style="font-weight:700;color:var(--sky);font-size:1rem;">${tr.current.year}</span>
              </div>
              <div style="font-size:0.8rem;color:var(--ink-2);margin-bottom:10px;">Pick 1 player from ${esc(tr.current.label)}:</div>
              <div style="display:flex;flex-direction:column;gap:6px;text-align:left;">
                ${candidates
                  .map((c) => {
                    const selected = activeCandidate?.playerId === c.playerId;
                    return `
                    <button type="button" data-cand="${c.playerId}" class="era-slot ${selected ? 'filled' : ''}" style="padding:8px 10px;border-color:${selected ? 'var(--accent)' : 'var(--line)'};background:${selected ? 'var(--accent-soft)' : 'var(--surface)'};">
                      <div style="min-width:0;">
                        <div style="font-weight:700;font-size:0.88rem;color:var(--ink);">${esc(c.name)}</div>
                        <div style="font-size:0.74rem;color:var(--ink-2);">${esc(c.role)} · ${esc(c.country)}</div>
                      </div>
                      <span class="mono" style="font-weight:700;color:var(--accent);font-size:0.86rem;">OVR ${c.rating}</span>
                    </button>
                  `;
                  })
                  .join('')}
              </div>
            `
                : `<div style="color:var(--ink-3);padding:16px 0;">Playing XI Complete (11/11)</div>`
          }
        </div>

        <button class="btn" type="button" id="tr-spin" ${tr.rerolls <= 0 || tr.results || allFilled || store.trSpinning ? 'disabled' : ''}>
          Spin Reel (${tr.rerolls} re-rolls left)
        </button>

        ${
          !tr.results && !allFilled
            ? `<button class="btn btn-ghost" type="button" id="tr-boost">Buy +3 Re-rolls (25 CR)</button>`
            : ''
        }

        <div style="padding:12px;border-radius:var(--radius);background:var(--base);border:1px solid var(--line);display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;">
          <div>
            <div style="font-size:0.7rem;color:var(--ink-3);">Base</div>
            <div class="mono" style="font-weight:700;font-size:0.95rem;">${m.baseOvr || '--'}</div>
          </div>
          <div>
            <div style="font-size:0.7rem;color:var(--ink-3);">Role Fit</div>
            <div class="mono" style="font-weight:700;font-size:0.95rem;color:var(--exact-edge);">+${m.fitBonus}</div>
          </div>
          <div>
            <div style="font-size:0.7rem;color:var(--ink-3);">Chem</div>
            <div class="mono" style="font-weight:700;font-size:0.95rem;color:var(--sky);">+${m.chemistryBonus}</div>
          </div>
          <div>
            <div style="font-size:0.7rem;color:var(--ink-3);">XI OVR</div>
            <div class="mono" style="font-weight:700;font-size:0.95rem;color:var(--accent);">${m.totalOvr || '--'}</div>
          </div>
        </div>

        <button class="btn btn-primary" type="button" id="tr-sim" ${!allFilled || tr.results ? 'disabled' : ''}>
          Simulate 14-Match Season (${filledCount}/11)
        </button>
      </div>

      <div class="panel" style="padding:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <h2 class="display" style="margin:0;font-size:1.55rem;">Playing XI (${filledCount}/11)</h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${
              m.chemistryPairs.length
                ? m.chemistryPairs
                    .map((p) => `<span class="status-chip won">${esc(p.team)} ×${p.count} (+${p.count - 1} OVR)</span>`)
                    .join('')
                : '<span class="mono" style="font-size:0.75rem;color:var(--ink-3);">Stack same-team players for Chemistry</span>'
            }
          </div>
        </div>

        <div class="era-slots">
          ${tr.slots
            .map((slot, idx) => {
              const isCap = tr.captainSlot === idx;
              const currentFits = activeCandidate && !slot.card && slot.roles.includes(activeCandidate.role);
              const cardFits = slot.card && slot.roles.includes(slot.card.role);
              return `
              <div class="era-slot ${slot.card ? 'filled' : ''}" style="padding:10px 12px;cursor:${slot.card || tr.results ? 'default' : 'pointer'};${currentFits ? 'border-color:var(--sky);' : ''}" ${
                !slot.card && !tr.results ? `data-slot="${idx}"` : ''
              }>
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span class="mono" style="font-size:0.75rem;color:var(--ink-3);">${idx + 1}.</span>
                    <span style="font-weight:700;font-size:0.9rem;">${esc(slot.name)}</span>
                    ${isCap ? '<span class="status-chip active">CAP</span>' : ''}
                    ${cardFits ? '<span class="status-chip won">Fit</span>' : ''}
                    ${currentFits ? '<span class="mono" style="font-size:0.72rem;color:var(--sky);">Role Fit</span>' : ''}
                  </div>
                  <div style="font-size:0.8rem;color:var(--ink-2);margin-top:2px;">
                    ${
                      slot.card
                        ? `<strong>${esc(slot.card.name)}</strong> · ${esc(slot.card.role)}`
                        : activeCandidate
                          ? `Lock <strong>${esc(activeCandidate.name)}</strong> here`
                          : `Preferred: ${esc(slot.roles.join(' / '))}`
                    }
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                  ${
                    slot.card
                      ? `${teamPill(slot.card.team)}
                         <span class="mono" style="font-size:0.78rem;color:var(--ink-2);">${slot.card.year}</span>
                         <span class="mono" style="color:var(--accent);font-weight:700;font-size:0.86rem;">${slot.card.rating}</span>
                         ${
                           !tr.results && !isCap
                             ? `<button type="button" class="btn btn-ghost" data-cap="${idx}" style="padding:3px 7px;font-size:0.72rem;">Cap</button>`
                             : ''
                         }`
                      : `<span class="mono" style="font-size:0.76rem;color:var(--ink-3);">Lock Here</span>`
                  }
                </div>
              </div>
            `;
            })
            .join('')}
        </div>

        ${
          tr.results
            ? `
          <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--line);">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
              <h3 class="display" style="margin:0;font-size:1.75rem;color:${
                simAnimating
                  ? 'var(--sky)'
                  : tr.results.wonFinal
                    ? 'var(--accent)'
                    : tr.results.qualified
                      ? 'var(--sky)'
                      : '#FCA5A5'
              };">
                ${
                  simAnimating
                    ? `Simulating Match ${shownCount}/${totalMatches}...`
                    : tr.results.wonFinal
                      ? tr.results.wins === 14
                        ? 'Undefeated 14-0 IPL Champions'
                        : 'IPL Champions'
                      : tr.results.qualified
                        ? 'Playoffs — Eliminated'
                        : 'Missed Playoffs'
                }
              </h3>
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="mono" style="font-size:0.88rem;">
                  ${simAnimating ? `${liveWins}W–${liveLosses}L (${liveWins * 2} pts)` : `#${tr.results.tableRank} · ${tr.results.wins}W–${tr.results.losses}L (${tr.results.points} pts · NRR ${tr.results.nrr >= 0 ? '+' : ''}${tr.results.nrr})`}
                </span>
                ${
                  simAnimating
                    ? `<button type="button" class="btn btn-ghost" id="tr-skip-sim" style="padding:5px 10px;font-size:0.78rem;">Skip</button>`
                    : `<button type="button" class="btn" id="tr-share" style="padding:6px 12px;font-size:0.8rem;">${icons.share(14)} Share Dynasty</button>`
                }
              </div>
            </div>

            <div class="match-log">
              ${visibleLog
                .map(
                  (match) =>
                    `<div class="match-pip ${match.won ? 'win' : 'loss'}" title="${esc(match.myScore)} vs ${esc(match.oppScore)} (${esc(match.margin)})">M${match.match}<br>${esc(match.opponent)}</div>`,
                )
                .join('')}
            </div>

            ${
              !simAnimating && tr.results.playoffs
                ? `
              <div style="margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;">
                <div style="padding:12px;border-radius:var(--radius);background:var(--base);border:1px solid ${tr.results.playoffs.q1.won ? 'var(--exact-edge)' : 'var(--line)'};">
                  <div class="mono" style="font-size:0.72rem;color:var(--ink-3);">Qualifier 1 vs ${esc(tr.results.playoffs.q1.opponent)}</div>
                  <div style="font-weight:700;margin-top:4px;">${esc(tr.results.playoffs.q1.myScore)} vs ${esc(tr.results.playoffs.q1.oppScore)}</div>
                  <div style="font-size:0.78rem;color:${tr.results.playoffs.q1.won ? 'var(--exact-edge)' : '#FCA5A5'};">${esc(tr.results.playoffs.q1.margin)}</div>
                </div>
                ${
                  tr.results.playoffs.q2
                    ? `
                  <div style="padding:12px;border-radius:var(--radius);background:var(--base);border:1px solid ${tr.results.playoffs.q2.won ? 'var(--exact-edge)' : 'var(--line)'};">
                    <div class="mono" style="font-size:0.72rem;color:var(--ink-3);">Qualifier 2 vs ${esc(tr.results.playoffs.q2.opponent)}</div>
                    <div style="font-weight:700;margin-top:4px;">${esc(tr.results.playoffs.q2.myScore)} vs ${esc(tr.results.playoffs.q2.oppScore)}</div>
                    <div style="font-size:0.78rem;color:${tr.results.playoffs.q2.won ? 'var(--exact-edge)' : '#FCA5A5'};">${esc(tr.results.playoffs.q2.margin)}</div>
                  </div>
                `
                    : ''
                }
                ${
                  tr.results.playoffs.final
                    ? `
                  <div style="padding:12px;border-radius:var(--radius);background:var(--base);border:1px solid ${tr.results.playoffs.final.won ? 'var(--accent)' : 'var(--danger)'};">
                    <div class="mono" style="font-size:0.72rem;color:var(--accent);">IPL Final vs ${esc(tr.results.playoffs.final.opponent)}</div>
                    <div style="font-weight:700;margin-top:4px;">${esc(tr.results.playoffs.final.myScore)} vs ${esc(tr.results.playoffs.final.oppScore)}</div>
                    <div style="font-size:0.78rem;color:${tr.results.playoffs.final.won ? 'var(--accent)' : '#FCA5A5'};">${esc(tr.results.playoffs.final.margin)}</div>
                  </div>
                `
                    : ''
                }
              </div>
              <div class="mono" style="margin-top:10px;font-size:0.8rem;color:var(--accent);">Season MVP: ${esc(tr.results.playoffs.mvp)}</div>
            `
                : ''
            }
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;

  viewport.querySelectorAll('[data-cand]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.trSelectedCandidate = Number(btn.dataset.cand);
      sfx.click();
      renderTitleRun();
    });
  });

  document.getElementById('tr-spin')?.addEventListener('click', async () => {
    try {
      store.trSpinning = true;
      renderTitleRun();
      const reelTeams = ['CSK 2011', 'MI 2020', 'RCB 2016', 'KKR 2024', 'SRH 2016', 'RR 2008', 'GT 2022'];
      let step = 0;
      const ticker = setInterval(() => {
        const el = document.getElementById('tr-spin-label');
        if (el) el.textContent = reelTeams[step % reelTeams.length];
        sfx.click();
        step += 1;
      }, 75);

      const res = await api.titlerunSpin();
      setTimeout(() => {
        clearInterval(ticker);
        store.trSpinning = false;
        store.titlerun = res.state;
        store.trSelectedCandidate = res.state.current?.candidates?.[0]?.playerId ?? null;
        renderTitleRun();
      }, 420);
    } catch (err) {
      store.trSpinning = false;
      toast(err.message, 'error');
      renderTitleRun();
    }
  });

  document.getElementById('tr-boost')?.addEventListener('click', async () => {
    try {
      const res = await api.titlerunBoost();
      store.titlerun = res.state;
      handleEnvelope(res);
      sfx.success();
      renderTitleRun();
    } catch (err) {
      sfx.error();
      toast(err.message, 'error');
    }
  });

  viewport.querySelectorAll('[data-slot]').forEach((el) => {
    el.addEventListener('click', async () => {
      if (store.trSpinning) return;
      try {
        const res = await api.titlerunAssign(Number(el.dataset.slot), store.trSelectedCandidate);
        store.titlerun = res.state;
        store.trSelectedCandidate = res.state.current?.candidates?.[0]?.playerId ?? null;
        sfx.success();
        renderTitleRun();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  viewport.querySelectorAll('[data-cap]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const res = await api.titlerunCaptain(Number(btn.dataset.cap));
        store.titlerun = res.state;
        sfx.click();
        renderTitleRun();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  document.getElementById('tr-sim')?.addEventListener('click', async () => {
    try {
      const res = await api.titlerunSimulate();
      store.titlerun = res.state;
      store.trSimShown = 1;
      renderTitleRun();

      const total = res.state.results?.log?.length || 14;
      const timer = setInterval(() => {
        if (store.route !== 'titlerun' || store.trSimShown === null || store.trSimShown >= total) {
          clearInterval(timer);
          if (store.trSimShown !== null && store.trSimShown >= total) {
            store.trSimShown = null;
            handleEnvelope(res);
            if (res.state.results?.wonFinal) {
              sfx.roar();
              launchConfetti();
            }
            renderTitleRun();
          }
          return;
        }
        store.trSimShown += 1;
        sfx.click();
        renderTitleRun();
      }, 130);
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('tr-skip-sim')?.addEventListener('click', () => {
    store.trSimShown = null;
    if (tr.results?.wonFinal) {
      sfx.roar();
      launchConfetti();
    }
    renderTitleRun();
  });

  document.getElementById('tr-share')?.addEventListener('click', () => {
    const outcome = tr.results.wonFinal ? 'IPL Champions' : tr.results.qualified ? 'Playoffs' : 'League Stage';
    const capName = tr.slots[tr.captainSlot]?.card?.name || '';
    const line = `DUGOUTDLE Title Run Dynasty · ${tr.results.wins}W-${tr.results.losses}L (${outcome})\nXI OVR: ${m.totalOvr} | Cap: ${capName}\n` +
      tr.results.log.map((x) => (x.won ? '🟩' : '🟥')).join('');
    navigator.clipboard?.writeText(line);
    toast('Dynasty scorecard copied to clipboard', 'success');
  });

  document.getElementById('tr-reset')?.addEventListener('click', async () => {
    try {
      const res = await api.titlerunReset();
      store.titlerun = res.state;
      store.trSimShown = null;
      store.trSelectedCandidate = res.state.current?.candidates?.[0]?.playerId ?? null;
      sfx.click();
      renderTitleRun();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

// ---------------------------------------------------------------------------
// 7. QUESTS & LEADERBOARD
// ---------------------------------------------------------------------------
function renderChallenges() {
  const quests = store.hub?.quests || [];
  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Daily Quests</h1>
        <p class="page-subtitle">Three shared objectives rotated every IST midnight. Progress tracks automatically across modes.</p>
      </div>
    </div>

    <div class="panel">
      ${quests
        .map(
          (q) => `
        <div class="quest-row">
          <div>
            <div style="font-weight:700;font-size:1.02rem;">${esc(q.title)}</div>
            <div style="font-size:0.88rem;color:var(--ink-2);margin-top:2px;">${esc(q.desc)}</div>
            <div class="mono" style="font-size:0.78rem;color:var(--accent);margin-top:6px;">
              Reward: +${q.rewards.dp} DP · +${q.rewards.coins} CR · +${q.rewards.xp} XP
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            <span class="mono" style="font-size:0.88rem;color:var(--ink-2);">${q.progress}/${q.target}</span>
            ${
              q.claimed
                ? '<span class="status-chip won">Claimed</span>'
                : q.ready
                  ? `<button type="button" class="btn btn-primary" data-claim="${esc(q.id)}">Claim</button>`
                  : '<span class="status-chip">In Progress</span>'
            }
          </div>
        </div>
      `,
        )
        .join('')}
    </div>
  `;

  viewport.querySelectorAll('[data-claim]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api.claimQuest(btn.dataset.claim);
        handleEnvelope(res);
        sfx.roar();
        launchConfetti();
        renderChallenges();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}

function renderLeaderboard() {
  const lb = store.leaderboard;
  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Dugout Standings</h1>
        <p class="page-subtitle">Live server rankings backed by the immutable DP ledger.</p>
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn ${store.leaderboardScope === 'all' ? 'btn-primary' : 'btn-ghost'}" data-scope="all">All-Time</button>
        <button type="button" class="btn ${store.leaderboardScope === 'today' ? 'btn-primary' : 'btn-ghost'}" data-scope="today">Today (IST)</button>
      </div>
    </div>

    <div class="panel" style="overflow-x:auto;">
      <table class="standings-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Player</th>
            <th>Level</th>
            <th>Streak</th>
            <th style="text-align:right;">DP</th>
            <th style="text-align:right;">CR</th>
          </tr>
        </thead>
        <tbody>
          ${
            lb.entries.length === 0
              ? '<tr><td colspan="6" style="text-align:center;color:var(--ink-3);padding:28px;">No DP logged yet for this window.</td></tr>'
              : lb.entries
                  .map(
                    (e) => `
              <tr class="${e.isYou ? 'is-you' : ''}">
                <td class="mono" style="font-weight:700;">#${e.rank}</td>
                <td>
                  <strong>${esc(e.handle)}</strong>
                  ${e.isYou ? '<span class="status-chip active" style="margin-left:6px;">You</span>' : ''}
                </td>
                <td style="color:var(--ink-2);">Lv.${e.level} · ${esc(e.title)}</td>
                <td class="mono">${e.streak}d</td>
                <td class="mono" style="text-align:right;font-weight:700;color:var(--sky);">${e.dp.toLocaleString()}</td>
                <td class="mono" style="text-align:right;color:var(--accent);">${e.coins.toLocaleString()}</td>
              </tr>
            `,
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>
  `;

  viewport.querySelectorAll('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      store.leaderboardScope = btn.dataset.scope;
      store.leaderboard = await api.leaderboard(store.leaderboardScope);
      renderLeaderboard();
    });
  });
}

// ---------------------------------------------------------------------------
// 7b. STATS & IPL ARCHIVE VIEW
// ---------------------------------------------------------------------------
function renderArchive() {
  const { user, totals, wordleDist } = store.stats;
  const { seasons, records } = store.archive;
  const maxDist = Math.max(1, ...wordleDist);

  viewport.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Career Stats & IPL Archive</h1>
        <p class="page-subtitle">Your personal mode telemetry and the complete 2008–${seasons[seasons.length - 1]?.season ?? 2026} IPL finals & cap winners.</p>
      </div>
      <div class="mono" style="font-size:0.85rem;color:var(--ink-2);">
        ${records.matchesPlayed?.toLocaleString() ?? ''} matches · ${seasons.length} seasons
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:24px;">
      <section class="panel" style="padding:20px;">
        <h2 class="display" style="margin:0 0 14px;font-size:1.5rem;">Mode Breakdown (${esc(user.handle)})</h2>
        ${
          totals.length === 0
            ? '<p style="color:var(--ink-3);margin:0;">Complete any mode to populate your career breakdown.</p>'
            : `<table class="standings-table">
                 <thead><tr><th>Mode</th><th style="text-align:right;">Played</th><th style="text-align:right;">Solved</th><th style="text-align:right;">Best</th></tr></thead>
                 <tbody>
                   ${totals
                     .map(
                       (t) => `
                     <tr>
                       <td style="font-weight:700;text-transform:capitalize;">${esc(t.mode)}</td>
                       <td class="mono" style="text-align:right;">${t.played}</td>
                       <td class="mono" style="text-align:right;color:var(--exact-edge);">${t.solved}</td>
                       <td class="mono" style="text-align:right;color:var(--accent);">${t.best}</td>
                     </tr>
                   `,
                     )
                     .join('')}
                 </tbody>
               </table>`
        }
      </section>

      <section class="panel" style="padding:20px;">
        <h2 class="display" style="margin:0 0 14px;font-size:1.5rem;">Wordle Guess Distribution</h2>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${wordleDist
            .map((count, idx) => {
              const pct = Math.round((count / maxDist) * 100);
              return `
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="mono" style="width:16px;font-weight:700;">${idx + 1}</span>
                <div style="flex:1;height:22px;background:var(--base);border:1px solid var(--line);border-radius:var(--radius-sm);overflow:hidden;">
                  <div style="height:100%;width:${count ? Math.max(8, pct) : 0}%;background:var(--accent);display:flex;align-items:center;justify-content:flex-end;padding:0 6px;">
                  </div>
                </div>
                <span class="mono" style="width:28px;text-align:right;font-size:0.85rem;">${count}</span>
              </div>
            `;
            })
            .join('')}
        </div>
      </section>
    </div>

    <section class="panel" style="overflow-x:auto;">
      <div style="padding:18px 20px 10px;">
        <h2 class="display" style="margin:0;font-size:1.55rem;">IPL Champions & Cap Winners</h2>
      </div>
      <table class="standings-table">
        <thead>
          <tr>
            <th>Season</th>
            <th>Champion</th>
            <th>Runner-Up</th>
            <th>Orange Cap</th>
            <th>Purple Cap</th>
            <th>Final POTM</th>
          </tr>
        </thead>
        <tbody>
          ${[...seasons]
            .reverse()
            .map(
              (s) => `
            <tr>
              <td class="mono" style="font-weight:700;color:var(--accent);">${s.season}</td>
              <td>${teamPill(s.champion)}</td>
              <td>${teamPill(s.runnerUp)}</td>
              <td><strong>${esc(s.orangeCap?.name)}</strong> <span class="mono" style="color:var(--ink-3);font-size:0.8rem;">(${s.orangeCap?.value})</span></td>
              <td><strong>${esc(s.purpleCap?.name)}</strong> <span class="mono" style="color:var(--ink-3);font-size:0.8rem;">(${s.purpleCap?.value})</span></td>
              <td style="color:var(--ink-2);">${esc(s.playerOfMatch)}</td>
            </tr>
          `,
            )
            .join('')}
        </tbody>
      </table>
    </section>
  `;
}

// ---------------------------------------------------------------------------
// 8. ACCOUNT MODAL (Upgrade Guest / Sign In / Sign Out)
// ---------------------------------------------------------------------------
function openAccountModal() {
  const user = store.hub?.user;
  if (!user) return;
  const body = document.getElementById('account-modal-body');

  if (!user.isGuest) {
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <h2 id="account-modal-title" class="display" style="margin:0;font-size:1.7rem;">${esc(user.handle)}</h2>
        <button id="acc-close" class="btn btn-ghost btn-icon" type="button" aria-label="Close">${icons.x(18)}</button>
      </div>
      <p style="color:var(--ink-2);margin:0 0 16px;">Signed in · Lv.${user.level} ${esc(user.title)} · ${user.dp.toLocaleString()} DP</p>
      <button id="acc-logout" class="btn btn-danger" type="button" style="width:100%;">Sign Out (Switch to New Guest)</button>
    `;
    document.getElementById('acc-close').addEventListener('click', closeAccountModal);
    document.getElementById('acc-logout').addEventListener('click', async () => {
      await api.logout();
      closeAccountModal();
      toast('Signed out');
      navigate(store.route);
    });
  } else {
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h2 id="account-modal-title" class="display" style="margin:0;font-size:1.7rem;">Save Your Dugout Profile</h2>
        <button id="acc-close" class="btn btn-ghost btn-icon" type="button" aria-label="Close">${icons.x(18)}</button>
      </div>
      <p style="color:var(--ink-2);font-size:0.88rem;margin:0 0 14px;">
        Currently playing as <strong>${esc(user.handle)}</strong>. Register to lock in your streak and DP, or sign in to an existing account.
      </p>
      <form id="acc-form" style="display:flex;flex-direction:column;gap:10px;">
        <input id="acc-handle" class="search-input" style="padding-left:14px;" placeholder="Handle (3–20 chars, e.g. yorker_king)" />
        <input id="acc-email" type="email" class="search-input" style="padding-left:14px;" placeholder="Email address" required />
        <input id="acc-pass" type="password" class="search-input" style="padding-left:14px;" placeholder="Password (min 6 chars)" required />
        <div style="display:flex;gap:8px;margin-top:6px;">
          <button type="submit" class="btn btn-primary" style="flex:1;">Save & Register</button>
          <button type="button" id="acc-login-btn" class="btn" style="flex:1;">Sign In</button>
        </div>
      </form>
    `;
    document.getElementById('acc-close').addEventListener('click', closeAccountModal);
    document.getElementById('acc-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.register(
          document.getElementById('acc-handle').value,
          document.getElementById('acc-email').value,
          document.getElementById('acc-pass').value,
        );
        store.hub.user = res.user;
        updateHUD();
        closeAccountModal();
        toast(`Profile saved as ${res.user.handle}`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    document.getElementById('acc-login-btn').addEventListener('click', async () => {
      try {
        const res = await api.login(
          document.getElementById('acc-email').value,
          document.getElementById('acc-pass').value,
        );
        store.hub.user = res.user;
        updateHUD();
        closeAccountModal();
        toast(`Welcome back, ${res.user.handle}`, 'success');
        navigate(store.route);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  document.getElementById('account-modal').classList.remove('hidden');
}

function closeAccountModal() {
  document.getElementById('account-modal').classList.add('hidden');
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
initStaticChrome();
navigate('hub');
