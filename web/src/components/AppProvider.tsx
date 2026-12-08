'use client';

import { useAuth } from '@clerk/react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, setClerkTokenGetter } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import type { Envelope, HubData } from '@/lib/types';

export interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'success' | 'gold' | 'error';
  fading?: boolean;
}

interface AppContextValue {
  hub: HubData | null;
  hubError: string | null;
  countdownText: string;
  refreshHub: () => Promise<void>;
  handleEnvelope: (data: Envelope) => void;
  toast: (message: string, kind?: ToastItem['kind']) => void;
  accountModalOpen: boolean;
  setAccountModalOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { getToken } = useAuth();
  const [hub, setHub] = useState<HubData | null>(null);
  const [hubError, setHubError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [countdownText, setCountdownText] = useState('--:--:--');
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const countdownBaseMs = useRef(0);

  useEffect(() => {
    setClerkTokenGetter(() => getToken());
    return () => setClerkTokenGetter(null);
  }, [getToken]);
  const countdownSyncedAt = useRef(0);
  const toastIdRef = useRef(1);

  const toast = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, fading: true } : t)));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 220);
    }, 3200);
  }, []);

  const syncCountdown = useCallback((msUntilReset?: number) => {
    if (typeof msUntilReset !== 'number') return;
    countdownBaseMs.current = msUntilReset;
    countdownSyncedAt.current = Date.now();
    setCountdownText(formatCountdown(msUntilReset));
  }, []);

  const refreshHub = useCallback(async () => {
    try {
      const data = await api.hub();
      setHub(data);
      setHubError(null);
      syncCountdown(data.msUntilReset);
    } catch (err) {
      setHubError(err instanceof Error ? err.message : 'Failed to load hub');
    }
  }, [syncCountdown]);

  const handleEnvelope = useCallback(
    (data: Envelope) => {
      if (data.msUntilReset !== undefined) syncCountdown(data.msUntilReset);
      if (data.user || data.quests) {
        setHub((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            user: data.user ?? prev.user,
            quests: data.quests ?? prev.quests,
          };
        });
      }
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
      } else if (data.notice) {
        toast(data.notice, 'success');
      }
    },
    [syncCountdown, toast],
  );

  useEffect(() => {
    refreshHub();
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: '#070E1E' }).catch(() => {});
    }
  }, [refreshHub]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!countdownSyncedAt.current) return;
      const elapsed = Date.now() - countdownSyncedAt.current;
      setCountdownText(formatCountdown(countdownBaseMs.current - elapsed));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountModalOpen(false);
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '/') {
        const search = document.querySelector<HTMLInputElement>('.main-viewport .search-input:not(:disabled)');
        if (search) {
          e.preventDefault();
          search.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <AppContext.Provider
      value={{
        hub,
        hubError,
        countdownText,
        refreshHub,
        handleEnvelope,
        toast,
        accountModalOpen,
        setAccountModalOpen,
      }}
    >
      <canvas id="confetti-canvas" />
      <div id="toast-stack" className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast ${t.kind}`}
            style={t.fading ? { opacity: 0, transition: 'opacity 200ms ease' } : undefined}
          >
            {t.message}
          </div>
        ))}
      </div>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
