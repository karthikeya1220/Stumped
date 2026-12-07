'use client';

import React, { useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { XIcon } from '@/lib/icons';

export function AccountModal() {
  const { hub, accountModalOpen, setAccountModalOpen, refreshHub, toast } = useApp();
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!accountModalOpen || !hub?.user) return null;
  const user = hub.user;

  const close = () => setAccountModalOpen(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.register(handle, email, password);
      await refreshHub();
      close();
      toast(`Profile saved as ${res.user.handle}`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.login(email, password);
      await refreshHub();
      close();
      toast(`Welcome back, ${res.user.handle}`, 'success');
      window.location.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Sign in failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.logout();
      await refreshHub();
      close();
      toast('Signed out');
      window.location.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Sign out failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-card">
        {!user.isGuest ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 id="account-modal-title" className="display" style={{ margin: 0, fontSize: '1.7rem' }}>
                {user.handle}
              </h2>
              <button className="btn btn-ghost btn-icon" type="button" aria-label="Close" onClick={close}>
                <XIcon size={18} />
              </button>
            </div>
            <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>
              Signed in · Lv.{user.level} {user.title} · {user.dp.toLocaleString()} DP
            </p>
            <button
              className="btn btn-danger"
              type="button"
              style={{ width: '100%' }}
              disabled={busy}
              onClick={handleLogout}
            >
              Sign Out (Switch to New Guest)
            </button>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="account-modal-title" className="display" style={{ margin: 0, fontSize: '1.7rem' }}>
                Save Your Dugout Profile
              </h2>
              <button className="btn btn-ghost btn-icon" type="button" aria-label="Close" onClick={close}>
                <XIcon size={18} />
              </button>
            </div>
            <p style={{ color: 'var(--ink-2)', fontSize: '0.88rem', margin: '0 0 14px' }}>
              Currently playing as <strong>{user.handle}</strong>. Register to lock in your streak and DP, or sign in
              to an existing account.
            </p>
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="search-input"
                style={{ paddingLeft: 14 }}
                placeholder="Handle (3–20 chars, e.g. yorker_king)"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
              />
              <input
                type="email"
                className="search-input"
                style={{ paddingLeft: 14 }}
                placeholder="Email address"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <input
                type="password"
                className="search-input"
                style={{ paddingLeft: 14 }}
                placeholder="Password (min 6 chars)"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={busy}>
                  Save & Register
                </button>
                <button type="button" className="btn" style={{ flex: 1 }} disabled={busy} onClick={handleLogin}>
                  Sign In
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
