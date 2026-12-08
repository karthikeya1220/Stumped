'use client';

import { Show, SignInButton } from '@clerk/react';
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { LeaderboardEntry } from '@/lib/types';

export default function LeaderboardPage() {
  const [scope, setScope] = useState<'all' | 'today'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (s: 'all' | 'today') => {
    try {
      setError(null);
      const res = await api.leaderboard(s);
      setEntries(res.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load standings');
    }
  }, []);

  useEffect(() => {
    load(scope);
  }, [scope, load]);

  if (error && !entries) {
    return (
      <div className="panel" style={{ padding: 32 }}>
        <h2 className="display" style={{ margin: '0 0 8px' }}>
          Could not load view
        </h2>
        <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>{error}</p>
        <button className="btn btn-primary" type="button" onClick={() => load(scope)}>
          Retry
        </button>
      </div>
    );
  }

  if (!entries) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading leaderboard...
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dugout Standings</h1>
          <p className="page-subtitle">Live server rankings backed by the immutable DP ledger.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn ${scope === 'all' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setScope('all')}
          >
            All-Time
          </button>
          <button
            type="button"
            className={`btn ${scope === 'today' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setScope('today')}
          >
            Today (IST)
          </button>
        </div>
      </div>

      <Show when="signed-out">
        <div
          className="panel"
          style={{
            padding: 16,
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong>Sign in to claim your ranked handle</strong>
            <div style={{ color: 'var(--ink-2)', fontSize: '0.88rem', marginTop: 2 }}>
              Link your Clerk account to lock in your DP, streaks, and spot on Dugout Standings
            </div>
          </div>
          <SignInButton mode="modal">
            <button type="button" className="btn btn-primary">
              Sign in with Clerk
            </button>
          </SignInButton>
        </div>
      </Show>

      <div className="panel" style={{ overflowX: 'auto' }}>
        <table className="standings-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Player</th>
              <th>Level</th>
              <th>Streak</th>
              <th style={{ textAlign: 'right' }}>DP</th>
              <th style={{ textAlign: 'right' }}>CR</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 28 }}>
                  No DP logged yet for this window.
                </td>
              </tr>
            ) : (
              entries.map((e) => (
                <tr key={`${e.rank}-${e.handle}`} className={e.isYou ? 'is-you' : ''}>
                  <td className="mono" style={{ fontWeight: 700 }}>
                    #{e.rank}
                  </td>
                  <td>
                    <strong>{e.handle}</strong>
                    {e.isYou && (
                      <span className="status-chip active" style={{ marginLeft: 6 }}>
                        You
                      </span>
                    )}
                  </td>
                  <td style={{ color: 'var(--ink-2)' }}>
                    Lv.{e.level} · {e.title}
                  </td>
                  <td className="mono">{e.streak}d</td>
                  <td className="mono" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--sky)' }}>
                    {e.dp.toLocaleString()}
                  </td>
                  <td className="mono" style={{ textAlign: 'right', color: 'var(--accent)' }}>
                    {e.coins.toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
