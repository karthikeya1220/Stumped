'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { TeamPill } from '@/lib/icons';
import type { ArchiveData, StatsData } from '@/lib/types';

export default function ArchivePage() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [archive, setArchive] = useState<ArchiveData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [statsData, archiveData] = await Promise.all([api.stats(), api.archiveSeasons()]);
      setStats(statsData);
      setArchive(archiveData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load archive');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error && (!stats || !archive)) {
    return (
      <div className="panel" style={{ padding: 32 }}>
        <h2 className="display" style={{ margin: '0 0 8px' }}>
          Could not load view
        </h2>
        <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>{error}</p>
        <button className="btn btn-primary" type="button" onClick={load}>
          Retry
        </button>
      </div>
    );
  }

  if (!stats || !archive) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading archive...
      </div>
    );
  }

  const { user, totals, wordleDist } = stats;
  const { seasons, records } = archive;
  const maxDist = Math.max(1, ...wordleDist);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Career Stats &amp; IPL Archive</h1>
          <p className="page-subtitle">
            Your personal mode telemetry and the complete 2008–{seasons[seasons.length - 1]?.season ?? 2026} IPL finals
            &amp; cap winners.
          </p>
        </div>
        <div className="mono" style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
          {records.matchesPlayed?.toLocaleString() ?? ''} matches · {seasons.length} seasons
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <section className="panel" style={{ padding: 20 }}>
          <h2 className="display" style={{ margin: '0 0 14px', fontSize: '1.5rem' }}>
            Mode Breakdown ({user.handle})
          </h2>
          {totals.length === 0 ? (
            <p style={{ color: 'var(--ink-3)', margin: 0 }}>Complete any mode to populate your career breakdown.</p>
          ) : (
            <table className="standings-table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th style={{ textAlign: 'right' }}>Played</th>
                  <th style={{ textAlign: 'right' }}>Solved</th>
                  <th style={{ textAlign: 'right' }}>Best</th>
                </tr>
              </thead>
              <tbody>
                {totals.map((t) => (
                  <tr key={t.mode}>
                    <td style={{ fontWeight: 700, textTransform: 'capitalize' }}>{t.mode}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>
                      {t.played}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', color: 'var(--exact-edge)' }}>
                      {t.solved}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', color: 'var(--accent)' }}>
                      {t.best}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <h2 className="display" style={{ margin: '0 0 14px', fontSize: '1.5rem' }}>
            Wordle Guess Distribution
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {wordleDist.map((count, idx) => {
              const pct = Math.round((count / maxDist) * 100);
              return (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono" style={{ width: 16, fontWeight: 700 }}>
                    {idx + 1}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 22,
                      background: 'var(--base)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-sm)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${count ? Math.max(8, pct) : 0}%`,
                        background: 'var(--accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        padding: '0 6px',
                      }}
                    />
                  </div>
                  <span className="mono" style={{ width: 28, textAlign: 'right', fontSize: '0.85rem' }}>
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="panel" style={{ overflowX: 'auto' }}>
        <div style={{ padding: '18px 20px 10px' }}>
          <h2 className="display" style={{ margin: 0, fontSize: '1.55rem' }}>
            IPL Champions &amp; Cap Winners
          </h2>
        </div>
        <table className="standings-table">
          <thead>
            <tr>
              <th>Season</th>
              <th>Champion</th>
              <th>Runner-Up</th>
              <th>Orange Cap</th>
              <th>Purple Cap</th>
              <th>Final POTM</th>
            </tr>
          </thead>
          <tbody>
            {[...seasons].reverse().map((s) => (
              <tr key={s.season}>
                <td className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                  {s.season}
                </td>
                <td>
                  <TeamPill code={s.champion} />
                </td>
                <td>
                  <TeamPill code={s.runnerUp} />
                </td>
                <td>
                  <strong>{s.orangeCap?.name}</strong>{' '}
                  <span className="mono" style={{ color: 'var(--ink-3)', fontSize: '0.8rem' }}>
                    ({s.orangeCap?.value})
                  </span>
                </td>
                <td>
                  <strong>{s.purpleCap?.name}</strong>{' '}
                  <span className="mono" style={{ color: 'var(--ink-3)', fontSize: '0.8rem' }}>
                    ({s.purpleCap?.value})
                  </span>
                </td>
                <td style={{ color: 'var(--ink-2)' }}>{s.playerOfMatch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
