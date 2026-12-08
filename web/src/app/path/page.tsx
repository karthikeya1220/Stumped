'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';
import { TeamLogo } from '@/components/TeamLogo';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { RefreshIcon } from '@/lib/icons';
import { teamTheme } from '@/lib/teams';
import type { PathState, PlayerSummary } from '@/lib/types';

function parseStint(raw: string): { years: string; team: string } {
  const parts = raw.split(':').map((p) => p.trim());
  if (parts.length >= 2) {
    return { years: parts[0], team: parts[1] };
  }
  return { years: '', team: raw.trim() };
}

export default function PathPage() {
  const { handleEnvelope, toast } = useApp();
  const [pathState, setPathState] = useState<PathState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.path();
      setPathState(data.state);
      handleEnvelope(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Franchise Path');
    }
  }, [handleEnvelope]);

  useEffect(() => {
    load();
  }, [load]);

  if (error && !pathState) {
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

  if (!pathState) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading path...
      </div>
    );
  }

  const ended = pathState.status !== 'playing';

  const onSelectPlayer = async (player: PlayerSummary) => {
    try {
      const res = await api.pathGuess(player.id);
      setPathState(res.state);
      handleEnvelope(res);
      if (res.result?.correct) {
        sfx.roar();
        launchConfetti();
      } else {
        sfx.error();
        toast(`${player.name} is not today’s path player`, 'error');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Guess failed', 'error');
    }
  };

  const onNewGame = async () => {
    try {
      const res = await api.pathNew();
      setPathState(res.state);
      handleEnvelope(res);
      sfx.click();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to start new game', 'error');
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Franchise Path{' '}
            {pathState.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{pathState.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            Identify the IPL cricketer from their career franchise timeline. Each miss reveals another stint.
          </p>
        </div>
        <div className="mono" style={{ fontSize: '0.9rem' }}>
          Misses: <strong style={{ color: 'var(--accent)' }}>{pathState.misses.length}/{pathState.maxMisses}</strong>
        </div>
      </div>

      <div className="panel" style={{ padding: 24 }}>
        <div
          className="path-timeline"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 20 }}
        >
          {pathState.stints.map((s, idx) => {
            const { years, team } = parseStint(s);
            const t = teamTheme(team);
            return (
              <React.Fragment key={`stint-${idx}`}>
                {idx > 0 && (
                  <span style={{ color: 'var(--ink-3)', fontWeight: 800, fontSize: 18 }} aria-hidden="true">
                    →
                  </span>
                )}
                <div
                  className="interactive-card pop-in"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 14px',
                    borderRadius: 14,
                    border: `2px solid ${t.accent}`,
                    background: `linear-gradient(135deg, ${t.primary}55, rgba(9, 19, 40, 0.92))`,
                    minWidth: 165,
                  }}
                >
                  <TeamLogo code={team} size={42} />
                  <div>
                    <div className="display" style={{ fontSize: '1rem', color: '#fff', lineHeight: 1.15 }}>
                      {t.name}
                    </div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: t.accent, fontWeight: 700, marginTop: 2 }}>
                      {years || team}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          {Array.from({ length: pathState.hidden }).map((_, idx) => (
            <React.Fragment key={`locked-${idx}`}>
              {(pathState.stints.length > 0 || idx > 0) && (
                <span style={{ color: 'var(--ink-3)', fontWeight: 800, fontSize: 18 }} aria-hidden="true">
                  →
                </span>
              )}
              <div
                className="path-node locked"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 14,
                  border: '2px dashed rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.03)',
                  minWidth: 150,
                }}
              >
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 10,
                    display: 'grid',
                    placeItems: 'center',
                    background: 'rgba(255,255,255,0.06)',
                    fontWeight: 900,
                    color: 'var(--ink-3)',
                  }}
                >
                  ?
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-3)' }}>Locked Stint</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Miss reveals</div>
                </div>
              </div>
            </React.Fragment>
          ))}
        </div>

        {pathState.clue && (
          <div
            style={{
              marginBottom: 16,
              padding: '10px 14px',
              borderRadius: 'var(--radius)',
              background: 'var(--accent-soft)',
              border: '1px solid var(--accent)',
              fontSize: '0.88rem',
            }}
          >
            <strong>Scout Clue:</strong> {pathState.clue.country} · {pathState.clue.role}
          </div>
        )}

        <PlayerSearch
          placeholder={ended ? 'Today’s Franchise Path is complete' : 'Name the cricketer...'}
          disabled={ended}
          onSelect={onSelectPlayer}
        />

        {ended && (
          <div
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 'var(--radius)',
              border: `1px solid ${pathState.status === 'won' ? 'var(--exact-edge)' : 'var(--danger)'}`,
              background: pathState.status === 'won' ? 'rgba(22,163,74,0.12)' : 'var(--danger-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div className="display" style={{ fontSize: '1.5rem' }}>
                {pathState.status === 'won' ? 'Timeline Decoded' : 'Out of Tries'}
              </div>
              <div style={{ color: 'var(--ink-2)', fontSize: '0.9rem' }}>
                Answer: <strong>{pathState.target?.name}</strong> ({pathState.target?.country},{' '}
                {pathState.target?.role})
              </div>
            </div>
            <button className="btn btn-primary" type="button" onClick={onNewGame}>
              <RefreshIcon size={15} /> Play New Game
            </button>
          </div>
        )}
      </div>
    </>
  );
}
