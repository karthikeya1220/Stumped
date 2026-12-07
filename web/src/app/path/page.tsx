'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { RefreshIcon } from '@/lib/icons';
import type { PathState, PlayerSummary } from '@/lib/types';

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
        <div className="path-timeline">
          {pathState.stints.map((s, idx) => (
            <div key={`stint-${idx}`} className="path-node">
              {s}
            </div>
          ))}
          {Array.from({ length: pathState.hidden }).map((_, idx) => (
            <div key={`locked-${idx}`} className="path-node locked">
              Locked Stint
            </div>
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
