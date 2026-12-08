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
import { CheckIcon, RefreshIcon, ShareIcon, TitleRunIcon, XIcon } from '@/lib/icons';
import type { GridState, PlayerSummary } from '@/lib/types';

function AxisBadge({ label, compact = false }: { label: string; compact?: boolean }) {
  const code = label.trim().toUpperCase();
  const isTeam = code in IPL_TEAMS;
  if (compact) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {isTeam && <TeamLogo code={code} size={20} />}
        <span>{label}</span>
      </span>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      {isTeam && <TeamLogo code={code} size={30} />}
      <span>{label}</span>
    </div>
  );
}

function rarityTierClass(rarity: number) {
  if (rarity < 5) return 'cult';
  if (rarity < 20) return 'uncommon';
  return '';
}

export default function GridPage() {
  const { handleEnvelope, toast } = useApp();
  const [grid, setGrid] = useState<GridState | null>(null);
  const [activeCell, setActiveCell] = useState<number | null>(null);
  const [hoveredCell, setHoveredCell] = useState<number | null>(null);
  const [lastLockedCell, setLastLockedCell] = useState<number | null>(null);
  const [lastWrongCell, setLastWrongCell] = useState<number | null>(null);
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
        if (!grid.cells[idx]) {
          sfx.paperFlip();
          setActiveCell(idx);
        }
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
        const pickedRarity = res.state.cells[cellIdx]?.rarity ?? 100;
        setLastLockedCell(cellIdx);
        setTimeout(() => setLastLockedCell((prev) => (prev === cellIdx ? null : prev)), 400);
        if (res.state.status === 'won') {
          sfx.roar();
          launchConfetti();
        } else {
          sfx.batHit(pickedRarity < 5);
        }
      } else {
        sfx.wicket();
        setLastWrongCell(cellIdx);
        setTimeout(() => setLastWrongCell((prev) => (prev === cellIdx ? null : prev)), 450);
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
  const focusCell = activeCell ?? hoveredCell;
  const focusRow = focusCell !== null ? Math.floor(focusCell / 3) : null;
  const focusCol = focusCell !== null ? focusCell % 3 : null;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">3×3 Immaculate Grid</h1>
          <p className="page-subtitle">
            Fill all 9 intersections with 9 distinct IPL cricketers. Press 1–9 to pick a square
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
                <ShareIcon size={16} /> Share Grid
              </button>
              <button className="btn btn-primary" type="button" onClick={onNewGame}>
                <RefreshIcon size={16} /> Play New Game
              </button>
            </>
          )}
        </div>
      </div>

      <div className="panel grid-panel">
        <div className="grid-scoreboard">
          <div className="grid-stats">
            <div className="grid-stat" aria-label={`${grid.lives} of ${grid.maxLives} lives remaining`}>
              <span>Lives</span>
              <span className="grid-lives-pips" aria-hidden="true">
                {Array.from({ length: grid.maxLives }).map((_, i) => (
                  <span key={i} className={`grid-life-pip ${i < grid.lives ? 'live' : ''}`} />
                ))}
              </span>
              <span className="grid-stat-value accent">
                {grid.lives}/{grid.maxLives}
              </span>
            </div>
            <div className="grid-stat">
              <span>Filled</span>
              <span className="grid-progress-track" aria-hidden="true">
                {grid.cells.map((cell, i) => (
                  <span
                    key={i}
                    className={`grid-progress-seg ${cell ? (cell.auto ? 'revealed' : 'filled') : ''}`}
                  />
                ))}
              </span>
              <span className="grid-stat-value">{grid.filled}/9</span>
            </div>
            {grid.immaculateScore !== null && (
              <div className="grid-stat">
                <span>Avg rarity</span>
                <span className="grid-stat-value sky">{grid.immaculateScore}%</span>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {ended && (
              <span className={`grid-outcome-pill ${grid.status === 'won' ? 'won' : grid.status === 'lost' ? 'lost' : ''}`}>
                {grid.status === 'won'
                  ? 'Immaculate 9/9'
                  : grid.status === 'lost'
                    ? `Out of lives · ${grid.filled}/9`
                    : 'Answers revealed'}
              </span>
            )}
            {grid.round > 1 && <span className="grid-round-meta">Round {grid.round}</span>}
          </div>
        </div>

        <div className="grid-matrix" onMouseLeave={() => setHoveredCell(null)}>
          <div className="grid-corner">
            <strong style={{ color: 'var(--accent)', fontWeight: 600 }}>IPL</strong>
            <span>3×3</span>
          </div>
          {grid.cols.map((col, idx) => (
            <div key={`col-${idx}`} className={`grid-axis ${focusCol === idx ? 'is-active' : ''}`}>
              <AxisBadge label={col} />
            </div>
          ))}
          {grid.rows.map((row, r) => (
            <React.Fragment key={`row-${r}`}>
              <div className={`grid-axis ${focusRow === r ? 'is-active' : ''}`}>
                <AxisBadge label={row} />
              </div>
              {[0, 1, 2].map((c) => {
                const idx = r * 3 + c;
                const cell = grid.cells[idx];
                const isCrosshair = focusRow === r || focusCol === c;
                if (cell) {
                  return (
                    <div
                      key={`cell-${idx}`}
                      className={`grid-cell ${cell.auto ? 'revealed' : 'filled'} ${lastLockedCell === idx ? 'just-locked' : ''}`}
                      onMouseEnter={() => setHoveredCell(idx)}
                    >
                      <span
                        className={`grid-cell-badge ${cell.auto ? 'auto' : 'exact'}`}
                        aria-hidden="true"
                      >
                        {cell.auto ? <TitleRunIcon size={12} /> : <CheckIcon size={12} />}
                      </span>
                      <PlayerAvatar name={cell.player.name} team={cell.player.team} size={48} />
                      <div className="grid-cell-name">{cell.player.name}</div>
                      {cell.rarity !== null && cell.rarity !== undefined && (
                        <span className={`grid-cell-rarity ${rarityTierClass(cell.rarity)}`}>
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
                    className={`grid-cell ${isCrosshair ? 'is-crosshair' : ''} ${lastWrongCell === idx ? 'just-wrong' : ''}`}
                    disabled={ended}
                    aria-label={`Select player for ${row} by ${grid.cols[c]}`}
                    onMouseEnter={() => setHoveredCell(idx)}
                    onFocus={() => setHoveredCell(idx)}
                    onBlur={() => setHoveredCell((prev) => (prev === idx ? null : prev))}
                    onClick={() => {
                      sfx.paperFlip();
                      setActiveCell(idx);
                    }}
                  >
                    {!ended && (
                      <span className="grid-cell-keycap" aria-hidden="true">
                        {idx + 1}
                      </span>
                    )}
                    <span className="grid-cell-empty">{ended ? 'Empty' : 'Select'}</span>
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
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
              <div>
                <h2 id="grid-modal-title" className="display" style={{ margin: 0, fontSize: '1.75rem', fontWeight: 600, letterSpacing: 0 }}>
                  Select IPL Cricketer
                </h2>
                <div className="grid-modal-intersection">
                  <AxisBadge label={grid.rows[modalRow]} compact />
                  <span className="grid-modal-cross" aria-hidden="true">×</span>
                  <AxisBadge label={grid.cols[modalCol]} compact />
                </div>
              </div>
              <button
                className="btn btn-ghost btn-icon"
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveCell(null)}
              >
                <XIcon size={16} />
              </button>
            </div>
            <PlayerSearch placeholder="Search IPL player" autoFocus onSelect={onSelectPlayer} />
          </div>
        </div>
      )}
    </>
  );
}
