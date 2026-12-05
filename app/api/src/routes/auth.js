import express from 'express';
import { DailyRun, QuestProgress, Sweep, TitleRun, User } from '../models/index.js';
import { createGuest, endSession, hashPassword, startSession, verifyPassword } from '../middleware/auth.js';
import { publicUser } from '../engine/progress.js';

export const authRouter = express.Router();

const HANDLE_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const handle = String(req.body?.handle ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!HANDLE_RE.test(handle)) {
      return res.status(400).json({ error: 'Handle must be 3–20 characters (letters, numbers, underscores).' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const handleTaken = await User.findOne({
      handleKey: handle.toLowerCase(),
      _id: { $ne: req.user.isGuest ? req.user._id : null },
    });
    if (handleTaken) return res.status(409).json({ error: 'That handle is already taken.' });

    const emailTaken = await User.findOne({ email });
    if (emailTaken) return res.status(409).json({ error: 'An account with that email already exists.' });

    let user;
    const passwordHash = hashPassword(password);
    if (req.user.isGuest) {
      user = await User.findByIdAndUpdate(
        req.user._id,
        { $set: { handle, handleKey: handle.toLowerCase(), email, passwordHash, isGuest: false } },
        { new: true },
      );
    } else {
      user = await User.create({
        handle,
        handleKey: handle.toLowerCase(),
        email,
        passwordHash,
        isGuest: false,
      });
    }

    const token = await startSession(res, user._id);
    res.json({ user: publicUser(user), token });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) return res.status(400).json({ error: 'Enter your email and password.' });

    const account = await User.findOne({ email });
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Adopt guest progress if currently on a guest session
    if (req.user.isGuest && String(req.user._id) !== String(account._id)) {
      const guestId = req.user._id;
      const runs = await DailyRun.find({ userId: guestId }).lean();
      for (const r of runs) {
        await DailyRun.updateOne(
          { userId: account._id, day: r.day, mode: r.mode },
          { $setOnInsert: { state: r.state, score: r.score, moves: r.moves, solved: r.solved, finished: r.finished } },
          { upsert: true },
        );
      }
      const sweeps = await Sweep.find({ userId: guestId }).lean();
      for (const s of sweeps) {
        await Sweep.updateOne({ userId: account._id, day: s.day }, { $setOnInsert: { claimedAt: s.claimedAt } }, { upsert: true });
      }
      const quests = await QuestProgress.find({ userId: guestId }).lean();
      for (const q of quests) {
        await QuestProgress.updateOne(
          { userId: account._id, day: q.day, challengeId: q.challengeId },
          { $setOnInsert: { progress: q.progress, claimed: q.claimed } },
          { upsert: true },
        );
      }
      const tr = await TitleRun.findOne({ userId: guestId }).lean();
      if (tr) {
        await TitleRun.updateOne(
          { userId: account._id },
          { $setOnInsert: { state: tr.state, day: tr.day, awarded: tr.awarded } },
          { upsert: true },
        );
      }
    }

    const token = await startSession(res, account._id);
    res.json({ user: publicUser(account), token });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    await endSession(req, res);
    const guest = await createGuest();
    const token = await startSession(res, guest._id);
    res.json({ user: publicUser(guest), token });
  } catch (err) {
    next(err);
  }
});
