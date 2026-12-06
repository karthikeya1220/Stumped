'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';
import { TeamPill } from '@/lib/icons';
import { copyShareText, formatGridShare } from '@/lib/share';

export default function GridPage() {
  const { handleEnvelope, toast } = useApp();
  const [state, setState] = useState<any>(null);
  const [activeCell, setActiveCell] = useState<number | null>(null);

  useEffect(() => {
    const infinite = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'infinite';
    api.grid().then(async (res) => {
      if (infinite && res.state?.status !== 'playing') {
        const next = await api.gridNew();
        setState(next.state);
        handleEnvelope(next);
        return;
      }
      setState(res.state);
      handleEnvelope(res);
    });
  }, [handleEnvelope]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCell(null);
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (state?.status === 'playing' && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (!state.cells[idx]) setActiveCell(idx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  if (!state) return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading 3×3 Grid...</div>;
  const ended = state.status !== 'playing';

  async function pickPlayer(player: any) {
    if (activeCell === null) return;
    const idx = activeCell;
    setActiveCell(null);
    try {
      const res = await api.gridCell(idx, player.id);
      setState(res.state);
      handleEnvelope(res);
      if (res.result?.valid) {
        sfx.success();
        if (res.state.status === 'won') launchConfetti();
      } else {
        sfx.error();
        toast(`${player.name} does not match both criteria`, 'error');
      }
    } catch (err: any) {
      sfx.error();
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            3×3 Immaculate Grid{' '}
            {state.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{state.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">Fill all 9 intersections with 9 distinct IPL cricketers. Press 1–9 to pick a square.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="mono" style={{ fontSize: '0.9rem' }}>
            Lives: <strong style={{ color: 'var(--accent)' }}>{state.lives}/{state.maxLives}</strong> · Filled:{' '}
            <strong>{state.filled}/9</strong>
            {state.immaculateScore !== null && (
              <>
                {' '}
                · Avg Rarity: <strong style={{ color: 'var(--sky)' }}>{state.immaculateScore}%</strong>
              </>
            )}
          </div>
          {!ended && state.lives < state.maxLives && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  const res = await api.gridLife();
                  setState(res.state);
                  handleEnvelope(res);
                  sfx.success();
                } catch (err: any) {
                  sfx.error();
                  toast(err.message, 'error');
                }
              }}
            >
              +1 Life (40 CR)
            </button>
          )}
          {!ended ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                const res = await api.gridReveal();
                setState(res.state);
                handleEnvelope(res);
              }}
            >
              Reveal Answers
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => copyShareText(formatGridShare(state), toast)}>
                Share Result
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await api.gridNew();
                  setState(res.state);
                  handleEnvelope(res);
                  sfx.click();
                }}
              >
                Play New Game
              </button>
            </>
          )}
        </div>
      </div>

      <div className="panel" style={{ padding: 20 }}>
        <div className="grid-matrix">
          <div className="grid-corner">
            <strong style={{ color: 'var(--accent)' }}>IPL</strong>
            <span>3×3</span>
          </div>
          {state.cols.map((col: string) => (
            <div key={col} className="grid-axis">
              {col}
            </div>
          ))}
          {state.rows.map((row: string, r: number) => (
            <>
              <div key={row} className="grid-axis">
                {row}
              </div>
              {[0, 1, 2].map((c) => {
                const idx = r * 3 + c;
                const cell = state.cells[idx];
                if (cell) {
                  return (
                    <div key={idx} className={`grid-cell ${cell.auto ? 'revealed' : 'filled'}`}>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.2 }}>{cell.player.name}</div>
                      <TeamPill code={cell.player.team} />
                      {cell.rarity !== null && cell.rarity !== undefined && (
                        <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-2)' }}>
                          {cell.rarity}% pick
                        </span>
                      )}
                    </div>
                  );
                }
                return (
                  <button key={idx} type="button" className="grid-cell" disabled={ended} onClick={() => setActiveCell(idx)}>
                    <span style={{ color: 'var(--ink-3)', fontSize: '0.8rem', fontWeight: 600 }}>
                      {ended ? 'Empty' : `Square ${idx + 1}`}
                    </span>
                  </button>
                );
              })}
            </>
          ))}
        </div>
      </div>

      {activeCell !== null && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setActiveCell(null)}>
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <h2 className="display" style={{ margin: 0, fontSize: '1.7rem' }}>
                  Select IPL Cricketer
                </h2>
                <div style={{ color: 'var(--ink-2)', fontSize: '0.9rem', marginTop: 2 }}>
                  {state.rows[Math.floor(activeCell / 3)]} × {state.cols[activeCell % 3]}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setActiveCell(null)}>
                ✕
              </button>
            </div>
            <PlayerSearch autoFocus placeholder="Search player for this square..." onSelect={pickPlayer} />
          </div>
        </div>
      )}
    </>
  );
}
