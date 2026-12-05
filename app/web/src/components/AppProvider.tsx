'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';

type ToastItem = { id: number; message: string; kind: 'info' | 'gold' | 'success' | 'error' };

type AppContextValue = {
  hub: any;
  refreshHub: () => Promise<void>;
  handleEnvelope: (data: any) => void;
  toast: (message: string, kind?: ToastItem['kind']) => void;
  openAccount: () => void;
  countdown: string;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function formatCountdown(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hub, setHub] = useState<any>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [countdownBase, setCountdownBase] = useState(0);
  const [syncedAt, setSyncedAt] = useState(0);
  const [countdown, setCountdown] = useState('--:--:--');

  const [handleInput, setHandleInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');

  const toast = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const refreshHub = useCallback(async () => {
    try {
      const data = await api.hub();
      setHub(data);
      if (typeof data.msUntilReset === 'number') {
        setCountdownBase(data.msUntilReset);
        setSyncedAt(Date.now());
      }
    } catch {
      /* ignore initial offline errors */
    }
  }, []);

  useEffect(() => {
    refreshHub();
  }, [refreshHub]);

  useEffect(() => {
    if (!syncedAt) return;
    const tick = () => setCountdown(formatCountdown(countdownBase - (Date.now() - syncedAt)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [countdownBase, syncedAt]);

  const handleEnvelope = useCallback(
    (data: any) => {
      if (typeof data.msUntilReset === 'number') {
        setCountdownBase(data.msUntilReset);
        setSyncedAt(Date.now());
      }
      setHub((prev: any) =>
        prev
          ? {
              ...prev,
              user: data.user ?? prev.user,
              quests: data.quests ?? prev.quests,
            }
          : prev,
      );
      if (data.rewards) {
        const parts: string[] = [];
        if (data.rewards.dp) parts.push(`+${data.rewards.dp} DP`);
        if (data.rewards.coins) parts.push(`+${data.rewards.coins} CR`);
        if (data.rewards.xp) parts.push(`+${data.rewards.xp} XP`);
        if (parts.length) toast(parts.join(' · '), 'gold');
      }
      if (data.sweep) {
        sfx.roar();
        launchConfetti();
        toast('Daily Sweep complete — +500 DP & +150 CR bonus banked', 'gold');
        refreshHub();
      } else if (data.notice) {
        toast(data.notice, 'success');
      }
    },
    [refreshHub, toast],
  );

  const user = hub?.user;

  async function submitRegister(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.register(handleInput, emailInput, passInput);
      setHub((prev: any) => (prev ? { ...prev, user: res.user } : prev));
      setAccountOpen(false);
      toast(`Profile saved as ${res.user.handle}`, 'success');
    } catch (err: any) {
      toast(err.message, 'error');
    }
  }

  async function submitLogin() {
    try {
      const res = await api.login(emailInput, passInput);
      setHub((prev: any) => (prev ? { ...prev, user: res.user } : prev));
      setAccountOpen(false);
      toast(`Welcome back, ${res.user.handle}`, 'success');
      refreshHub();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
      setAccountOpen(false);
      toast('Signed out');
      refreshHub();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  }

  return (
    <AppContext.Provider value={{ hub, refreshHub, handleEnvelope, toast, openAccount: () => setAccountOpen(true), countdown }}>
      <canvas id="confetti-canvas" />
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>

      {children}

      {accountOpen && user && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setAccountOpen(false)}>
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="display" style={{ margin: 0, fontSize: '1.7rem' }}>
                {user.isGuest ? 'Save Your Stumped Profile' : user.handle}
              </h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setAccountOpen(false)}>
                ✕
              </button>
            </div>
            {user.isGuest ? (
              <>
                <p style={{ color: 'var(--ink-2)', fontSize: '0.88rem', margin: '0 0 14px' }}>
                  Playing as <strong>{user.handle}</strong>. Register to lock in your streak & DP, or sign in to an existing account.
                </p>
                <form onSubmit={submitRegister} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input
                    className="search-input"
                    style={{ paddingLeft: 14 }}
                    placeholder="Handle (3–20 chars)"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                  />
                  <input
                    type="email"
                    required
                    className="search-input"
                    style={{ paddingLeft: 14 }}
                    placeholder="Email address"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                  />
                  <input
                    type="password"
                    required
                    className="search-input"
                    style={{ paddingLeft: 14 }}
                    placeholder="Password (min 6 chars)"
                    value={passInput}
                    onChange={(e) => setPassInput(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                      Save & Register
                    </button>
                    <button type="button" className="btn" style={{ flex: 1 }} onClick={submitLogin}>
                      Sign In
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>
                  Signed in · Lv.{user.level} {user.title} · {user.dp.toLocaleString()} DP
                </p>
                <button type="button" className="btn btn-danger" style={{ width: '100%' }} onClick={handleLogout}>
                  Sign Out (Switch to New Guest)
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}
