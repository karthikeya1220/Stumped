export interface User {
  id: number;
  handle: string;
  isGuest: boolean;
  level: number;
  title: string;
  dp: number;
  coins: number;
  xp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  streak: number;
  bestStreak: number;
}

export interface PlayerSummary {
  id: number;
  name: string;
  country: string;
  role: string;
  team: string;
  debut: number;
  titles: number;
  matches: number;
}

export interface Rewards {
  dp?: number;
  coins?: number;
  xp?: number;
}

export interface Quest {
  id: string;
  title: string;
  desc: string;
  progress: number;
  target: number;
  ready: boolean;
  claimed: boolean;
  rewards: { dp: number; coins: number; xp: number };
}

export interface ModeSummary {
  status: 'unplayed' | 'playing' | 'won' | 'lost';
  finished: boolean;
}

export interface HubData {
  day: string;
  dayNumber: number;
  msUntilReset: number;
  completedCount: number;
  rosterSize: number;
  user: User;
  summary: Record<'wordle' | 'grid' | 'path' | 'trivia', ModeSummary>;
  quests: Quest[];
  history: Array<{ day: string; completed: number }>;
}

export interface Envelope {
  msUntilReset?: number;
  user?: User;
  quests?: Quest[];
  rewards?: Rewards;
  sweep?: boolean;
  notice?: string;
}

export interface ClueValue {
  state: 'exact' | 'close' | 'miss';
  dir?: 'up' | 'down' | 'eq';
}

export interface WordleGuess {
  player: PlayerSummary;
  clue: {
    nation: ClueValue;
    role: ClueValue;
    team: ClueValue;
    debut: ClueValue;
    titles: ClueValue;
    matches: ClueValue;
  };
}

export interface WordleState {
  day: string;
  round: number;
  status: 'playing' | 'won' | 'lost';
  maxGuesses: number;
  attemptsLeft: number;
  guesses: WordleGuess[];
  hints?: Array<{ label: string; value: string }>;
  target?: PlayerSummary;
}

export interface GridCell {
  player: PlayerSummary;
  rarity?: number | null;
  auto?: boolean;
}

export interface GridState {
  day: string;
  round: number;
  status: 'playing' | 'won' | 'lost';
  rows: string[];
  cols: string[];
  cells: Array<GridCell | null>;
  lives: number;
  maxLives: number;
  filled: number;
  immaculateScore: number | null;
}

export interface PathState {
  day: string;
  round: number;
  status: 'playing' | 'won' | 'lost';
  stints: string[];
  hidden: number;
  misses: number[];
  maxMisses: number;
  clue?: { country: string; role: string } | null;
  target?: PlayerSummary;
}

export interface TriviaQuestion {
  q: string;
  category: string;
  options: string[];
}

export interface TriviaAnswer {
  correct: boolean;
  answerIndex: number;
  explanation: string;
}

export interface TriviaState {
  day: string;
  round: number;
  status: 'playing' | 'won' | 'lost' | 'done';
  index: number;
  total: number;
  score: number;
  streak: number;
  bestStreak: number;
  questions: TriviaQuestion[];
  answers: TriviaAnswer[];
}

export interface TitleRunCandidate {
  playerId: number;
  name: string;
  role: string;
  country: string;
}

export interface TitleRunSlot {
  name: string;
  roles: string[];
  card: {
    playerId: number;
    name: string;
    role: string;
    team: string;
    year: number;
  } | null;
}

export interface TitleRunMatch {
  match: number;
  opponent: string;
  won: boolean;
  myScore: string;
  oppScore: string;
  margin: string;
}

export interface TitleRunPlayoffMatch {
  opponent: string;
  won: boolean;
  myScore: string;
  oppScore: string;
  margin: string;
}

export interface TitleRunState {
  rerolls: number;
  captainSlot: number;
  current: {
    team: string;
    year: number;
    label: string;
    champion: boolean;
    candidates: TitleRunCandidate[];
  } | null;
  slots: TitleRunSlot[];
  metrics?: {
    baseOvr: number;
    fitBonus: number;
    chemistryBonus: number;
    captainBonus: number;
    totalOvr: number;
    chemistryPairs: Array<{ team: string; count: number }>;
    fitCount: number;
  };
  results?: {
    wins: number;
    losses: number;
    points: number;
    nrr: number;
    tableRank: number;
    qualified: boolean;
    wonFinal: boolean;
    log: TitleRunMatch[];
    playoffs?: {
      q1: TitleRunPlayoffMatch;
      q2?: TitleRunPlayoffMatch;
      final?: TitleRunPlayoffMatch;
      mvp: string;
    };
  } | null;
}

export interface LeaderboardEntry {
  rank: number;
  handle: string;
  isYou: boolean;
  level: number;
  title: string;
  streak: number;
  dp: number;
  coins: number;
}

export interface StatsData {
  user: User;
  totals: Array<{ mode: string; played: number; solved: number; best: number | string }>;
  wordleDist: number[];
}

export interface ArchiveData {
  seasons: Array<{
    season: number;
    champion: string;
    runnerUp: string;
    orangeCap?: { name: string; value: number | string };
    purpleCap?: { name: string; value: number | string };
    playerOfMatch: string;
  }>;
  records: { matchesPlayed?: number };
}
