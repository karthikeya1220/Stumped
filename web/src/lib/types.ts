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
  flag?: string;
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
  freeClues?: Array<{ label: string; value: string; unlockedAt: number }>;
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
  team?: string;
  year?: number;
  label?: string;
  champion?: boolean;
  rating?: number;
  sixes?: number;
  matches?: number;
  runs?: number;
  wickets?: number;
}

export interface TitleRunSlot {
  key?: string;
  name: string;
  roles: string[];
  card: {
    playerId: number;
    name: string;
    role: string;
    team: string;
    year: number;
    rating?: number;
    sixes?: number;
  } | null;
}

export interface TitleRunMatch {
  match: number;
  opponent: string;
  won: boolean;
  superOver?: boolean;
  pitch?: string;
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
  wildcards?: { reroll: boolean; scout: boolean; swap: boolean };
  revealed?: boolean;
  seed?: string | null;
  captainSlot: number;
  impactPlayer?: TitleRunCandidate | null;
  current: {
    team: string;
    year: number;
    label: string;
    champion: boolean;
    candidates: TitleRunCandidate[];
  } | null;
  slots: TitleRunSlot[];
  metrics?: {
    baseOvr?: number;
    fitBonus?: number;
    chemistryBonus?: number;
    captainBonus?: number;
    impactBonus?: number;
    totalOvr?: number;
    totalSixes?: number | null;
    chemistryPairs: Array<{ team: string; count: number }>;
    synergies?: string[];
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

export interface AuctionPlayer {
  id: number;
  name: string;
  role: string;
  country: string;
  flag: string;
  overseas: boolean;
  team: string;
  teams: string[];
  matches: number;
  runs: number;
  wickets: number;
  sixes?: number;
  ovr: number;
  base: number;
  price?: number;
  paid?: number;
  holder?: string | null;
}

export interface AuctionState {
  variant: 'sixes' | 'season';
  franchise: string;
  purse: number;
  maxBid: number;
  rtmLeft: number;
  overseasCount: number;
  maxOverseas: number;
  squadSize: number;
  targetSixes: number;
  lotNumber: number;
  totalLots: number;
  squad: AuctionPlayer[];
  lot: AuctionPlayer | null;
  nextBid: number;
  bidLadder: number[];
  blocked: string | null;
  rivals: Array<{ code: string; purse: number; count: number; overseas: number }>;
  last: { playerId: number; name: string; winner: string | null; price: number; sixes: number; ovr: number } | null;
  rtm: { winner: string; price: number; playerName: string } | null;
  totalSixes: number;
  season: { avgOvr: number; wins: number; losses: number; qualified: boolean; wonFinal: boolean } | null;
  finished: boolean;
  won: boolean;
}

export interface BlitzPlayerCard {
  id: number;
  name: string;
  role: string;
  team: string;
  teams: string[];
  matches: number;
  flag: string;
  value?: number;
}

export interface BlitzState {
  variant: 'sixes' | 'mixed';
  stat: 'sixes' | 'runs' | 'wickets' | 'matches';
  streak: number;
  bestStreak: number;
  seconds: number;
  left: BlitzPlayerCard;
  right: BlitzPlayerCard;
  out: boolean;
  timedOut: boolean;
  finished: boolean;
  freeChances: number;
  secondChanceCost: number;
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
