'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayerSearch } from '@/components/PlayerSearch';
import { TeamLogo } from '@/components/TeamLogo';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { shareResult } from '@/lib/share';
import { IPL_TEAMS } from '@/lib/teams';
import { RefreshIcon, ShareIcon, XIcon } from '@/lib/icons';
import type { GridState, PlayerSummary } from '@/lib/types';

function AxisBadge({ label }: { label: string }) {
  const code = label.trim().toUpperCase();
  const isTeam = code in IPL_TEAMS;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      {isTeam && <TeamLogo code={code} size={30} />}
      <span>{label}</span>
    </div>
  );
}

export default function GridPage() {
  const { handleEnvelope, toast } = useApp();
  const [grid, setGrid] = useState<GridState | null>(null);
  const [activeCell, setActiveCell] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.grid();
      setGrid(data.state);
      handleEnvelope(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Grid');
    }
  }, [handleEnvelope]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveCell(null);
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (grid?.status === 'playing' && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (!grid.cells[idx]) setActiveCell(idx);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [grid]);

  if (error && !grid) {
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

  if (!grid) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading grid...
      </div>
    );
  }

  const ended = grid.status !== 'playing';

  const onSelectPlayer = async (player: PlayerSummary) => {
    if (activeCell === null) return;
    const cellIdx = activeCell;
    setActiveCell(null);
    try {
      const res = await api.gridCell(cellIdx, player.id);
      setGrid(res.state);
      handleEnvelope(res);
      if (res.result?.valid) {
        sfx.success();
        if (res.state.status === 'won') launchConfetti();
      } else {
        sfx.error();
        toast(`${player.name} does not match both criteria`, 'error');
      }
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Selection failed', 'error');
    }
  };

  const onBuyLife = async () => {
    try {
      const res = await api.gridLife();
      setGrid(res.state);
      handleEnvelope(res);
      sfx.success();
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Could not add life', 'error');
    }
  };

  const onReveal = async () => {
    try {
      const res = await api.gridReveal();
      setGrid(res.state);
      handleEnvelope(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not reveal answers', 'error');
    }
  };

  const onNewGame = async () => {
    try {
      const res = await api.gridNew();
      setGrid(res.state);
      handleEnvelope(res);
      sfx.click();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start new grid', 'error');
    }
  };

  const onShare = async () => {
    const rows = [0, 1, 2].map((r) =>
      [0, 1, 2]
        .map((c) => {
          const cell = grid.cells[r * 3 + c];
          return cell && !cell.auto ? '🟩' : '⬛';
        })
        .join(''),
    );
    const mode = await shareResult('Stumped 3×3 Grid', `Stumped 3×3 Grid (${grid.day}) ${grid.filled}/9\n${rows.join('\n')}`);
    if (mode === 'copied') toast('Grid summary copied to clipboard', 'success');
  };

  const modalRow = activeCell !== null ? Math.floor(activeCell / 3) : 0;
  const modalCol = activeCell !== null ? activeCell % 3 : 0;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            3×3 Immaculate Grid{' '}
            {grid.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{grid.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            Fill all 9 intersections with 9 distinct IPL cricketers. Press 1–9 to pick a square.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="mono" style={{ fontSize: '0.9rem' }}>
            Lives: <strong style={{ color: 'var(--accent)' }}>{grid.lives}/{grid.maxLives}</strong> · Filled:{' '}
            <strong>{grid.filled}/9</strong>
            {grid.immaculateScore !== null && (
              <>
                {' '}
                · Avg Rarity: <strong style={{ color: 'var(--sky)' }}>{grid.immaculateScore}%</strong>
              </>
            )}
          </div>
          {!ended && grid.lives < grid.maxLives && (
            <button className="btn" type="button" onClick={onBuyLife}>
              +1 Life (40 CR)
            </button>
          )}
          {!ended ? (
            <button className="btn btn-ghost" type="button" onClick={onReveal}>
              Reveal Answers
            </button>
          ) : (
            <>
              <button className="btn" type="button" onClick={onShare}>
                <ShareIcon size={15} /> Share Grid
              </button>
              <button className="btn btn-primary" type="button" onClick={onNewGame}>
                <RefreshIcon size={15} /> Play New Game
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
          {grid.cols.map((col, idx) => (
            <div key={`col-${idx}`} className="grid-axis">
              <AxisBadge label={col} />
            </div>
          ))}
          {grid.rows.map((row, r) => (
            <React.Fragment key={`row-${r}`}>
              <div className="grid-axis">
                <AxisBadge label={row} />
              </div>
              {[0, 1, 2].map((c) => {
                const idx = r * 3 + c;
                const cell = grid.cells[idx];
                if (cell) {
                  return (
                    <div
                      key={`cell-${idx}`}
                      className={`grid-cell pop-in ${cell.auto ? 'revealed' : 'filled'}`}
                      style={{ position: 'relative', gap: 5 }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          width: 18,
                          height: 18,
                          borderRadius: '50%',
                          background: cell.auto ? '#f59e0b' : '#22c55e',
                          color: '#060916',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: '0.68rem',
                          fontWeight: 900,
                        }}
                        aria-hidden="true"
                      >
                        {cell.auto ? '★' : '✓'}
                      </span>
                      <PlayerAvatar name={cell.player.name} team={cell.player.team} size={48} />
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', lineHeight: 1.15, textAlign: 'center' }}>
                        {cell.player.name}
                      </div>
                      {cell.rarity !== null && cell.rarity !== undefined && (
                        <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-2)' }}>
                          {cell.rarity}% pick
                        </span>
                      )}
                    </div>
                  );
                }
                return (
                  <button
                    key={`cell-${idx}`}
                    type="button"
                    className="grid-cell"
                    disabled={ended}
                    onClick={() => setActiveCell(idx)}
                  >
                    <span style={{ color: 'var(--ink-3)', fontSize: '0.8rem', fontWeight: 600 }}>
                      {ended ? 'Empty' : `Square ${idx + 1}`}
                    </span>
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      {activeCell !== null && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="grid-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveCell(null);
          }}
        >
          <div className="modal-card">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <div>
                <h2 id="grid-modal-title" className="display" style={{ margin: 0, fontSize: '1.7rem' }}>
                  Select IPL Cricketer
                </h2>
                <div style={{ color: 'var(--ink-2)', fontSize: '0.9rem', marginTop: 2 }}>
                  {grid.rows[modalRow]} × {grid.cols[modalCol]}
                </div>
              </div>
              <button
                className="btn btn-ghost btn-icon"
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveCell(null)}
              >
                <XIcon size={18} />
              </button>
            </div>
            <PlayerSearch placeholder="Search player for this square..." autoFocus onSelect={onSelectPlayer} />
          </div>
        </div>
      )}
    </>
  );
}
