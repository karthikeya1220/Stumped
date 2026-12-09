import express from 'express';
import {
  createAccount,
  createGuest,
  endSession,
  login,
  startSession,
} from '../auth.js';
import { fail } from '../http.js';
import { User } from '../models/index.js';
import { publicUser } from '../progress.js';

export const authRouter = express.Router();

const HANDLE_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

authRouter.post('/register', async (req, res) => {
  const handle = String(req.body?.handle ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!HANDLE_RE.test(handle)) {
    return fail(res, 400, 'Handle must be 3–20 characters (letters, numbers, underscores).');
  }
  if (!EMAIL_RE.test(email)) {
    return fail(res, 400, 'Enter a valid email address.');
  }
  if (password.length < 6) {
    return fail(res, 400, 'Password must be at least 6 characters.');
  }

  const handleFilter = req.user.isGuest
    ? { handleKey: handle.toLowerCase(), _id: { $ne: req.user._id } }
    : { handleKey: handle.toLowerCase() };
  const handleTaken = await User.exists(handleFilter);
  if (handleTaken) return fail(res, 409, 'That handle is already taken.');

  const emailTaken = await User.exists({ email });
  if (emailTaken) return fail(res, 409, 'An account with that email already exists.');

  const user = await createAccount({
    handle,
    email,
    password,
    guestId: req.user.isGuest ? req.user._id : null,
  });

  const sessionToken = await startSession(res, user._id);
  res.json({ user: publicUser(user), sessionToken });
});

authRouter.post('/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) return fail(res, 400, 'Enter your email and password.');

  const account = await login({ email, password, currentUser: req.user });
  if (!account) return fail(res, 401, 'Invalid email or password.');

  const sessionToken = await startSession(res, account._id);
  res.json({ user: publicUser(account), sessionToken });
});

authRouter.post('/logout', async (req, res) => {
  await endSession(req, res);
  const guest = await createGuest();
  const sessionToken = await startSession(res, guest._id);
  res.json({ user: publicUser(guest), sessionToken });
});
