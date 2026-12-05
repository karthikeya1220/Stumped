'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { TeamPill } from '@/lib/icons';

export default function ArchivePage() {
  const [stats, setStats] = useState<any>(null);
  const [archive, setArchive] = useState<any>(null);

  useEffect(() => {
    Promise.all([api.stats(), api.archiveSeasons()]).then(([s, a]) => {
      setStats(s);
      setArchive(a);
    });
  }, []);

  if (!stats || !archive) {
    return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading stats & archive...</div>;
  }

  const maxDist = Math.max(1, ...stats.wordleDist);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Career Stats & IPL Archive</h1>
          <p className="page-subtitle">Your personal mode telemetry and the complete 2008–2026 IPL finals & cap winners.</p>
        </div>
        <div className="mono" style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
          {archive.records.matchesPlayed?.toLocaleString()} matches · {archive.seasons.length} seasons
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, marginBottom: 24 }}>
        <section className="panel" style={{ padding: 20 }}>
          <h2 className="display" style={{ margin: '0 0 14px', fontSize: '1.5rem' }}>
            Mode Breakdown ({stats.user.handle})
          </h2>
          {stats.totals.length === 0 ? (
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
                {stats.totals.map((t: any) => (
                  <tr key={t.mode}>
                    <td style={{ fontWeight: 700, textTransform: 'capitalize' }}>{t.mode}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>{t.played}</td>
                    <td className="mono" style={{ textAlign: 'right', color: 'var(--exact-edge)' }}>{t.solved}</td>
                    <td className="mono" style={{ textAlign: 'right', color: 'var(--accent)' }}>{t.best}</td>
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
            {stats.wordleDist.map((count: number, idx: number) => {
              const pct = Math.round((count / maxDist) * 100);
              return (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono" style={{ width: 16, fontWeight: 700 }}>
                    {idx + 1}
                  </span>
                  <div style={{ flex: 1, height: 22, background: 'var(--base)', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${count ? Math.max(8, pct) : 0}%`, background: 'var(--accent)' }} />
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
            IPL Champions & Cap Winners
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
            {[...archive.seasons].reverse().map((s: any) => (
              <tr key={s.season}>
                <td className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                  {s.season}
                </td>
                <td><TeamPill code={s.champion} /></td>
                <td><TeamPill code={s.runnerUp} /></td>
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
