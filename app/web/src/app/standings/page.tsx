'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export default function StandingsPage() {
  const [scope, setScope] = useState<'all' | 'today'>('all');
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api.leaderboard(scope).then(setData);
  }, [scope]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Stumped Standings</h1>
          <p className="page-subtitle">Live MongoDB rankings backed by the immutable DP ledger.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className={`btn ${scope === 'all' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setScope('all')}>
            All-Time
          </button>
          <button type="button" className={`btn ${scope === 'today' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setScope('today')}>
            Today (IST)
          </button>
        </div>
      </div>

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
            {!data || data.entries.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 28 }}>
                  No DP logged yet for this window.
                </td>
              </tr>
            ) : (
              data.entries.map((e: any) => (
                <tr key={e.handle} className={e.isYou ? 'is-you' : ''}>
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
