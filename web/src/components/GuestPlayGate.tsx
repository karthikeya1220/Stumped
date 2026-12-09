'use client';

import { SignInButton, SignUpButton } from '@clerk/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { useClerkAuthState } from '@/components/ClerkClientProvider';
import { sfx } from '@/lib/audio';

const MAX_GUEST_GAMES = 2;
const STORAGE_KEY = 'stumped_guest_modes';

const GAME_ROUTES: Record<string, string> = {
  '/wordle': 'wordle',
  '/grid': 'grid',
  '/path': 'path',
  '/trivia': 'trivia',
  '/titlerun': 'titlerun',
  '/auction': 'auction',
  '/blitz': 'blitz',
};

function readStoredModes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function GuestPlayGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { hub } = useApp();
  const { hasClerk, isLoaded, isSignedIn } = useClerkAuthState();
  const [storedModes, setStoredModes] = useState<string[]>([]);

  const normalizedPath = pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  const activeMode = GAME_ROUTES[normalizedPath] ?? null;

  useEffect(() => {
    const existing = readStoredModes();
    const serverFinished = hub?.summary
      ? (['wordle', 'grid', 'path', 'trivia'] as const).filter((m) => hub.summary[m]?.finished)
      : [];
    const merged = Array.from(new Set([...existing, ...serverFinished]));

    if (activeMode && !merged.includes(activeMode) && merged.length < MAX_GUEST_GAMES) {
      merged.push(activeMode);
    }

    if (typeof window !== 'undefined' && merged.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    }
    setStoredModes(merged);
  }, [activeMode, hub]);

  if (!activeMode || !isLoaded || isSignedIn) {
    return <>{children}</>;
  }

  const usedCount = storedModes.length;
  const isAllowedMode = storedModes.includes(activeMode);
  const blocked = usedCount >= MAX_GUEST_GAMES && !isAllowedMode;
  const remaining = Math.max(0, MAX_GUEST_GAMES - usedCount);

  if (blocked) {
    return (
      <div className="panel" style={{ padding: 32, maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 className="page-title" style={{ marginBottom: 8 }}>
          Free guest limit reached
        </h1>
        <p style={{ color: 'var(--ink-2)', margin: '0 0 24px' }}>
          You have played {MAX_GUEST_GAMES} of {MAX_GUEST_GAMES} free guest games. Sign in to unlock all 7 IPL
          arenas, save your streaks, and rank on Dugout Standings.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {hasClerk ? (
            <>
              <SignInButton mode="modal">
                <button type="button" className="btn btn-primary" onClick={() => sfx.click()}>
                  Sign in to continue
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button type="button" className="btn" onClick={() => sfx.click()}>
                  Create free account
                </button>
              </SignUpButton>
            </>
          ) : (
            <Link href="/" className="btn btn-primary">
              Back to Hub
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className="panel"
        style={{
          padding: '10px 16px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          fontSize: '0.85rem',
        }}
      >
        <span style={{ color: 'var(--ink-2)' }}>
          Guest mode: <strong className="mono">{usedCount}/{MAX_GUEST_GAMES}</strong> free games used
          {remaining > 0 ? ` (${remaining} left)` : ' — last free game'}
        </span>
        {hasClerk && (
          <SignInButton mode="modal">
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '4px 12px', fontSize: '0.8rem' }}
              onClick={() => sfx.paperFlip()}
            >
              Sign in for unlimited play
            </button>
          </SignInButton>
        )}
      </div>
      {children}
    </>
  );
}
