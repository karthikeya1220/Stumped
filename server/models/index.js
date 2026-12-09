import mongoose from 'mongoose';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    handle: { type: String, required: true },
    handleKey: { type: String, required: true, unique: true, index: true },
    email: { type: String, unique: true, sparse: true },
    passwordHash: { type: String, default: null },
    isGuest: { type: Boolean, default: true },
    xp: { type: Number, default: 0 },
    coins: { type: Number, default: 0 },
    dp: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    lastStreakDay: { type: String, default: null },
  },
  { timestamps: true },
);

const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true },
);

const dailyRunSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true, index: true },
    mode: { type: String, required: true },
    state: { type: Schema.Types.Mixed, required: true },
    score: { type: Number, default: 0 },
    moves: { type: Number, default: 0 },
    solved: { type: Boolean, default: false },
    finished: { type: Boolean, default: false },
  },
  { timestamps: true },
);
dailyRunSchema.index({ userId: 1, day: 1, mode: 1 }, { unique: true });

const titleRunSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    state: { type: Schema.Types.Mixed, required: true },
    day: { type: String, default: null },
    awarded: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const auctionRunSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    state: { type: Schema.Types.Mixed, required: true },
    day: { type: String, default: null },
    awarded: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const blitzRunSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    state: { type: Schema.Types.Mixed, required: true },
    bestStreak: { type: Number, default: 0 },
    day: { type: String, default: null },
  },
  { timestamps: true },
);

const questProgressSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true },
  challengeId: { type: String, required: true },
  progress: { type: Number, default: 0 },
  claimed: { type: Boolean, default: false },
});
questProgressSchema.index({ userId: 1, day: 1, challengeId: 1 }, { unique: true });

const sweepSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true },
  claimedAt: { type: Date, default: Date.now },
});
sweepSchema.index({ userId: 1, day: 1 }, { unique: true });

const ledgerSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true, index: true },
  source: { type: String, required: true },
  dp: { type: Number, default: 0 },
  coins: { type: Number, default: 0 },
  xp: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});
ledgerSchema.index({ userId: 1, day: 1 });

const gridPickSchema = new Schema({
  boardIndex: { type: Number, required: true },
  cellIndex: { type: Number, required: true },
  playerId: { type: Number, required: true },
  picks: { type: Number, default: 0 },
});
gridPickSchema.index({ boardIndex: 1, cellIndex: 1, playerId: 1 }, { unique: true });

const playerSchema = new Schema({
  id: { type: Number, required: true, unique: true, index: true },
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true, index: true },
  country: { type: String, required: true },
  flag: { type: String, default: '🏏' },
  role: { type: String, required: true },
  captain: { type: Boolean, default: false },
  currentTeam: { type: String, required: true },
  debut: { type: Number, required: true },
  lastSeason: { type: Number, required: true },
  titles: { type: Number, default: 0 },
  runs: { type: Number, default: 0 },
  wickets: { type: Number, default: 0 },
  matches: { type: Number, default: 0 },
  sixes: { type: Number, default: 0 },
  bestScore: { type: Number, default: 0 },
  teams: [{ type: String }],
  path: [{ type: String }],
});

const seasonSchema = new Schema({
  season: { type: Number, required: true, unique: true, index: true },
  champion: { type: String, required: true },
  runnerUp: { type: String, required: true },
  finalDate: { type: String },
  finalVenue: { type: String },
  playerOfMatch: { type: String },
  margin: { type: Schema.Types.Mixed },
  orangeCap: { type: Schema.Types.Mixed },
  purpleCap: { type: Schema.Types.Mixed },
});

const triviaQuestionSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  category: { type: String, required: true },
  q: { type: String, required: true },
  options: [{ type: String }],
  answer: { type: String, required: true },
  exp: { type: String, default: '' },
});

const metaRecordSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true },
});

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Session = mongoose.models.Session || mongoose.model('Session', sessionSchema);
export const DailyRun = mongoose.models.DailyRun || mongoose.model('DailyRun', dailyRunSchema);
export const TitleRun = mongoose.models.TitleRun || mongoose.model('TitleRun', titleRunSchema);
export const AuctionRun = mongoose.models.AuctionRun || mongoose.model('AuctionRun', auctionRunSchema);
export const BlitzRun = mongoose.models.BlitzRun || mongoose.model('BlitzRun', blitzRunSchema);
export const QuestProgress =
  mongoose.models.QuestProgress || mongoose.model('QuestProgress', questProgressSchema);
export const Sweep = mongoose.models.Sweep || mongoose.model('Sweep', sweepSchema);
export const Ledger = mongoose.models.Ledger || mongoose.model('Ledger', ledgerSchema);
export const GridPick = mongoose.models.GridPick || mongoose.model('GridPick', gridPickSchema);
export const Player = mongoose.models.Player || mongoose.model('Player', playerSchema);
export const Season = mongoose.models.Season || mongoose.model('Season', seasonSchema);
export const TriviaQuestion =
  mongoose.models.TriviaQuestion || mongoose.model('TriviaQuestion', triviaQuestionSchema);
export const MetaRecord = mongoose.models.MetaRecord || mongoose.model('MetaRecord', metaRecordSchema);
