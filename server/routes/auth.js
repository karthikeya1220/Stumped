import express from 'express';
import {
  createAccount,
  createGuest,
  endSession,
  login,
  startSession,
} from '../auth.js';
import { sql } from '../db.js';
import { fail } from '../http.js';
import { publicUser } from '../progress.js';

export const authRouter = express.Router();

const HANDLE_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

authRouter.post('/register', (req, res) => {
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

  const handleTaken = sql('SELECT id FROM users WHERE handle_key = ? AND id != ?').get(
    handle.toLowerCase(),
    req.user.is_guest ? req.user.id : -1,
  );
  if (handleTaken) return fail(res, 409, 'That handle is already taken.');

  const emailTaken = sql('SELECT id FROM users WHERE email = ?').get(email);
  if (emailTaken) return fail(res, 409, 'An account with that email already exists.');

  const user = createAccount({
    handle,
    email,
    password,
    guestId: req.user.is_guest ? req.user.id : null,
  });

  const sessionToken = startSession(res, user.id);
  res.json({ user: publicUser(user), sessionToken });
});

authRouter.post('/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) return fail(res, 400, 'Enter your email and password.');

  const account = login({ email, password, currentUser: req.user });
  if (!account) return fail(res, 401, 'Invalid email or password.');

  const sessionToken = startSession(res, account.id);
  res.json({ user: publicUser(account), sessionToken });
});

authRouter.post('/logout', (req, res) => {
  endSession(req, res);
  const guest = createGuest();
  const sessionToken = startSession(res, guest.id);
  res.json({ user: publicUser(guest), sessionToken });
});
