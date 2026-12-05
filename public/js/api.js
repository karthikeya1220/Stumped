async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  hub: () => request('/api/hub'),
  searchPlayers: (q) => request(`/api/players?q=${encodeURIComponent(q)}`),
  claimQuest: (id) => request(`/api/quests/${encodeURIComponent(id)}/claim`, { method: 'POST' }),
  leaderboard: (scope = 'all') => request(`/api/leaderboard?scope=${encodeURIComponent(scope)}`),

  wordle: () => request('/api/daily/wordle'),
  wordleNew: () => request('/api/daily/wordle/new', { method: 'POST' }),
  wordleHint: () => request('/api/daily/wordle/hint', { method: 'POST' }),
  wordleGuess: (playerId) =>
    request('/api/daily/wordle/guess', { method: 'POST', body: JSON.stringify({ playerId }) }),

  grid: () => request('/api/daily/grid'),
  gridNew: () => request('/api/daily/grid/new', { method: 'POST' }),
  gridLife: () => request('/api/daily/grid/life', { method: 'POST' }),
  gridCell: (index, playerId) =>
    request('/api/daily/grid/cell', { method: 'POST', body: JSON.stringify({ index, playerId }) }),
  gridReveal: () => request('/api/daily/grid/reveal', { method: 'POST' }),

  path: () => request('/api/daily/path'),
  pathNew: () => request('/api/daily/path/new', { method: 'POST' }),
  pathGuess: (playerId) =>
    request('/api/daily/path/guess', { method: 'POST', body: JSON.stringify({ playerId }) }),

  trivia: () => request('/api/daily/trivia'),
  triviaNew: () => request('/api/daily/trivia/new', { method: 'POST' }),
  triviaAnswer: (index, choice) =>
    request('/api/daily/trivia/answer', { method: 'POST', body: JSON.stringify({ index, choice }) }),

  titlerun: () => request('/api/titlerun'),
  titlerunSpin: () => request('/api/titlerun/spin', { method: 'POST' }),
  titlerunBoost: () => request('/api/titlerun/boost', { method: 'POST' }),
  titlerunAssign: (slot, playerId) =>
    request('/api/titlerun/assign', { method: 'POST', body: JSON.stringify({ slot, playerId }) }),
  titlerunCaptain: (slot) =>
    request('/api/titlerun/captain', { method: 'POST', body: JSON.stringify({ slot }) }),
  titlerunSimulate: () => request('/api/titlerun/simulate', { method: 'POST' }),
  titlerunReset: () => request('/api/titlerun/reset', { method: 'POST' }),

  stats: () => request('/api/stats'),
  archiveSeasons: () => request('/api/archive/seasons'),

  register: (handle, email, password) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify({ handle, email, password }) }),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
};
