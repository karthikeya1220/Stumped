'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';

export default function PathPage() {
  const { handleEnvelope, toast } = useApp();
  const [state, setState] = useState<any>(null);

  useEffect(() => {
    api.path().then((res) => {
      setState(res.state);
      handleEnvelope(res);
    });
  }, [handleEnvelope]);

  if (!state) return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading Franchise Path...</div>;
  const ended = state.status !== 'playing';

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Franchise Path{' '}
            {state.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{state.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">Identify the IPL cricketer from their career franchise timeline.</p>
        </div>
        <div className="mono" style={{ fontSize: '0.9rem' }}>
          Misses: <strong style={{ color: 'var(--accent)' }}>{state.misses.length}/{state.maxMisses}</strong>
        </div>
      </div>

      <div className="panel" style={{ padding: 24 }}>
        <div className="path-timeline">
          {state.stints.map((s: string, i: number) => (
            <div key={i} className="path-node">
              {s}
            </div>
          ))}
          {Array.from({ length: state.hidden }).map((_, i) => (
            <div key={i} className="path-node locked">
              Locked Stint
            </div>
          ))}
        </div>

        {state.clue && (
          <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 'var(--radius)', background: 'var(--accent-soft)', border: '1px solid var(--accent)', fontSize: '0.88rem' }}>
            <strong>Scout Clue:</strong> {state.clue.country} · {state.clue.role}
          </div>
        )}

        <PlayerSearch
          placeholder={ended ? 'Round complete' : 'Name the cricketer...'}
          disabled={ended}
          onSelect={async (player) => {
            try {
              const res = await api.pathGuess(player.id);
              setState(res.state);
              handleEnvelope(res);
              if (res.result?.correct) {
                sfx.roar();
                launchConfetti();
              } else {
                sfx.error();
                toast(`${player.name} is not this path player`, 'error');
              }
            } catch (err: any) {
              toast(err.message, 'error');
            }
          }}
        />

        {ended && (
          <div
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 'var(--radius)',
              border: `1px solid ${state.status === 'won' ? 'var(--exact-edge)' : 'var(--danger)'}`,
              background: state.status === 'won' ? 'rgba(22,163,74,0.12)' : 'var(--danger-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div className="display" style={{ fontSize: '1.5rem' }}>
                {state.status === 'won' ? 'Timeline Decoded' : 'Out of Tries'}
              </div>
              <div style={{ color: 'var(--ink-2)', fontSize: '0.9rem' }}>
                Answer: <strong>{state.target?.name}</strong> ({state.target?.country}, {state.target?.role})
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const res = await api.pathNew();
                setState(res.state);
                handleEnvelope(res);
                sfx.click();
              }}
            >
              Play New Game
            </button>
          </div>
        )}
      </div>
    </>
  );
}
