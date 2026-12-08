import type {
  ArchiveData,
  AuctionState,
  BlitzState,
  Envelope,
  GridState,
  HubData,
  LeaderboardEntry,
  PathState,
  PlayerSummary,
  StatsData,
  TitleRunState,
  TriviaState,
  User,
  WordleState,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const TOKEN_KEY = 'stumped_token';
let clerkTokenGetter: (() => Promise<string | null>) | null = null;

export function setClerkTokenGetter(getter: (() => Promise<string | null>) | null) {
  clerkTokenGetter = getter;
}

function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

function storeToken(token: string | null | undefined) {
  if (typeof window === 'undefined' || !token) return;
  localStorage.setItem(TOKEN_KEY, token);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (clerkTokenGetter) {
    const clerkToken = await clerkTokenGetter().catch(() => null);
    if (clerkToken) headers['X-Clerk-Token'] = clerkToken;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: API_BASE ? 'include' : 'same-origin',
    ...options,
    headers,
  });

  const headerToken = res.headers.get('X-Session-Token');
  if (headerToken) storeToken(headerToken);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }

  if (data && typeof data === 'object' && 'sessionToken' in data) {
    storeToken((data as { sessionToken?: string }).sessionToken);
  }
  return data as T;
}

export const api = {
  hub: () => request<HubData>('/api/hub'),
  searchPlayers: (q: string) => request<{ players: PlayerSummary[] }>(`/api/players?q=${encodeURIComponent(q)}`),
  claimQuest: (id: string) => request<Envelope>(`/api/quests/${encodeURIComponent(id)}/claim`, { method: 'POST' }),
  leaderboard: (scope: 'all' | 'today' = 'all') =>
    request<{ entries: LeaderboardEntry[] }>(`/api/leaderboard?scope=${encodeURIComponent(scope)}`),

  wordle: () => request<Envelope & { state: WordleState }>('/api/daily/wordle'),
  wordleNew: () => request<Envelope & { state: WordleState }>('/api/daily/wordle/new', { method: 'POST' }),
  wordleHint: () => request<Envelope & { state: WordleState }>('/api/daily/wordle/hint', { method: 'POST' }),
  wordleGuess: (playerId: number) =>
    request<Envelope & { state: WordleState; result?: { correct: boolean } }>('/api/daily/wordle/guess', {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),

  grid: () => request<Envelope & { state: GridState }>('/api/daily/grid'),
  gridNew: () => request<Envelope & { state: GridState }>('/api/daily/grid/new', { method: 'POST' }),
  gridLife: () => request<Envelope & { state: GridState }>('/api/daily/grid/life', { method: 'POST' }),
  gridCell: (index: number, playerId: number) =>
    request<Envelope & { state: GridState; result?: { valid: boolean } }>('/api/daily/grid/cell', {
      method: 'POST',
      body: JSON.stringify({ index, playerId }),
    }),
  gridReveal: () => request<Envelope & { state: GridState }>('/api/daily/grid/reveal', { method: 'POST' }),

  path: () => request<Envelope & { state: PathState }>('/api/daily/path'),
  pathNew: () => request<Envelope & { state: PathState }>('/api/daily/path/new', { method: 'POST' }),
  pathGuess: (playerId: number) =>
    request<Envelope & { state: PathState; result?: { correct: boolean } }>('/api/daily/path/guess', {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),

  trivia: () => request<Envelope & { state: TriviaState }>('/api/daily/trivia'),
  triviaNew: () => request<Envelope & { state: TriviaState }>('/api/daily/trivia/new', { method: 'POST' }),
  triviaAnswer: (index: number, choice: number) =>
    request<Envelope & { state: TriviaState; result?: { correct: boolean; done?: boolean } }>('/api/daily/trivia/answer', {
      method: 'POST',
      body: JSON.stringify({ index, choice }),
    }),

  titlerun: () => request<Envelope & { state: TitleRunState }>('/api/titlerun'),
  titlerunSpin: () => request<Envelope & { state: TitleRunState }>('/api/titlerun/spin', { method: 'POST' }),
  titlerunBoost: () => request<Envelope & { state: TitleRunState }>('/api/titlerun/boost', { method: 'POST' }),
  titlerunAssign: (slot: number, playerId: number) =>
    request<Envelope & { state: TitleRunState }>('/api/titlerun/assign', {
      method: 'POST',
      body: JSON.stringify({ slot, playerId }),
    }),
  titlerunCaptain: (slot: number) =>
    request<Envelope & { state: TitleRunState }>('/api/titlerun/captain', {
      method: 'POST',
      body: JSON.stringify({ slot }),
    }),
  titlerunSimulate: () => request<Envelope & { state: TitleRunState }>('/api/titlerun/simulate', { method: 'POST' }),
  titlerunReset: (seed?: string) =>
    request<Envelope & { state: TitleRunState }>('/api/titlerun/reset', {
      method: 'POST',
      body: JSON.stringify(seed ? { seed } : {}),
    }),
  titlerunWildcard: (kind: 'reroll' | 'scout' | 'swap', slot?: number) =>
    request<Envelope & { state: TitleRunState }>('/api/titlerun/wildcard', {
      method: 'POST',
      body: JSON.stringify(slot !== undefined ? { kind, slot } : { kind }),
    }),
  titlerunImpact: () => request<Envelope & { state: TitleRunState }>('/api/titlerun/impact', { method: 'POST' }),

  auction: () => request<Envelope & { state: AuctionState }>('/api/auction'),
  auctionStart: (variant: 'sixes' | 'season', franchise: string) =>
    request<Envelope & { state: AuctionState }>('/api/auction/start', {
      method: 'POST',
      body: JSON.stringify({ variant, franchise }),
    }),
  auctionBid: (max?: number) =>
    request<Envelope & { state: AuctionState }>('/api/auction/bid', {
      method: 'POST',
      body: JSON.stringify(max !== undefined ? { max } : {}),
    }),
  auctionPass: () => request<Envelope & { state: AuctionState }>('/api/auction/pass', { method: 'POST' }),
  auctionRtm: (accept: boolean) =>
    request<Envelope & { state: AuctionState }>('/api/auction/rtm', {
      method: 'POST',
      body: JSON.stringify({ accept }),
    }),

  blitz: () => request<Envelope & { state: BlitzState }>('/api/blitz'),
  blitzStart: (variant: 'sixes' | 'mixed') =>
    request<Envelope & { state: BlitzState }>('/api/blitz/start', {
      method: 'POST',
      body: JSON.stringify({ variant }),
    }),
  blitzGuess: (guess: 'higher' | 'lower' | 'timeout') =>
    request<Envelope & { state: BlitzState }>('/api/blitz/guess', {
      method: 'POST',
      body: JSON.stringify({ guess }),
    }),
  blitzChance: () => request<Envelope & { state: BlitzState }>('/api/blitz/chance', { method: 'POST' }),

  stats: () => request<StatsData>('/api/stats'),
  archiveSeasons: () => request<ArchiveData>('/api/archive/seasons'),

  register: (handle: string, email: string, password: string) =>
    request<{ user: User; sessionToken?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ handle, email, password }),
    }),
  login: (email: string, password: string) =>
    request<{ user: User; sessionToken?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean; sessionToken?: string }>('/api/auth/logout', { method: 'POST' }),
};
