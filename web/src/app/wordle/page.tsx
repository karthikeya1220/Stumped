'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';
import { TeamLogo } from '@/components/TeamLogo';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { shareResult } from '@/lib/share';
import { RefreshIcon, ShareIcon } from '@/lib/icons';
import type { ClueValue, PlayerSummary, WordleState } from '@/lib/types';

function ClueTile({
  label,
  clue,
  isDir = false,
  children,
}: {
  label?: string;
  clue: ClueValue;
  isDir?: boolean;
  children?: React.ReactNode;
}) {
  const cls =
    clue.state === 'exact'
      ? 'tile-exact'
      : clue.state === 'close'
        ? 'tile-close'
        : isDir
          ? 'tile-dir-miss'
          : 'tile-miss';
  return (
    <div className={`wordle-tile ${cls}`}>
      {isDir && clue.dir === 'up' && <span className="tile-sub">↑</span>}
      {isDir && clue.dir === 'down' && <span className="tile-sub">↓</span>}
      {children ?? <span>{label}</span>}
    </div>
  );
}

function buildWordleDeduction(w: WordleState) {
  const confirmed: Record<string, string> = {};
  const ruledOut = new Set<string>();
  for (const g of w.guesses) {
    const { player: p, clue: c } = g;
    if (c.nation.state === 'exact') confirmed.Nation = p.country;
    else ruledOut.add(p.country);
    if (c.role.state === 'exact') confirmed.Role = p.role;
    if (c.team.state === 'exact') confirmed.Team = p.team;
    else if (c.team.state === 'miss') ruledOut.add(p.team);
    if (c.debut.state === 'exact') confirmed.Debut = String(p.debut);
    if (c.titles.state === 'exact') confirmed.Titles = String(p.titles);
  }
  for (const h of w.hints || []) {
    confirmed[h.label] = h.value;
  }
  return { confirmed: Object.entries(confirmed), ruledOut: [...ruledOut].slice(0, 8) };
}

export default function WordlePage() {
  const { handleEnvelope, toast } = useApp();
  const [wordle, setWordle] = useState<WordleState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastCountRef = useRef(0);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.wordle();
      lastCountRef.current = data.state.guesses.length;
      setWordle(data.state);
      handleEnvelope(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Wordle');
    }
  }, [handleEnvelope]);

  useEffect(() => {
    load();
  }, [load]);

  if (error && !wordle) {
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

  if (!wordle) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading wordle...
      </div>
    );
  }

  const ended = wordle.status !== 'playing';
  const deduction = buildWordleDeduction(wordle);
  const prevCount = lastCountRef.current;

  const onSelectPlayer = async (player: PlayerSummary) => {
    try {
      const res = await api.wordleGuess(player.id);
      lastCountRef.current = wordle.guesses.length;
      setWordle(res.state);
      handleEnvelope(res);
      if (res.result?.correct) {
        sfx.roar();
        launchConfetti();
      } else if (res.state.status === 'lost') {
        sfx.error();
      } else {
        sfx.click();
      }
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Guess failed', 'error');
    }
  };

  const onHint = async () => {
    try {
      const res = await api.wordleHint();
      setWordle(res.state);
      handleEnvelope(res);
      sfx.success();
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Hint failed', 'error');
    }
  };

  const onNewGame = async () => {
    try {
      const res = await api.wordleNew();
      lastCountRef.current = 0;
      setWordle(res.state);
      handleEnvelope(res);
      sfx.click();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to start new game', 'error');
    }
  };

  const onShare = async () => {
    const emojiRow = (c: WordleState['guesses'][number]['clue']) =>
      (['nation', 'role', 'team', 'debut', 'titles', 'matches'] as const)
        .map((k) => (c[k].state === 'exact' ? '🟩' : c[k].state === 'close' ? '🟨' : '⬛'))
        .join('');
    const text =
      `Stumped Wordle (${wordle.day}) ${wordle.status === 'won' ? wordle.guesses.length : 'X'}/${wordle.maxGuesses}\n` +
      wordle.guesses.map((g) => emojiRow(g.clue)).join('\n');
    const mode = await shareResult('Stumped Wordle', text);
    if (mode === 'copied') toast('Match summary copied to clipboard', 'success');
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            IPL Player Wordle{' '}
            {wordle.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{wordle.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            Guess the mystery cricketer in {wordle.maxGuesses} tries. Press / to search. Green is exact; amber is
            close or former franchise.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="mono" style={{ fontSize: '0.9rem', color: 'var(--ink-2)' }}>
            Attempts left: <strong style={{ color: 'var(--accent)' }}>{wordle.attemptsLeft}/{wordle.maxGuesses}</strong>
          </div>
          {!ended && (
            <button className="btn" type="button" onClick={onHint}>
              Scout Hint (30 CR)
            </button>
          )}
        </div>
      </div>

      <div className="panel" style={{ padding: 20 }}>
        <PlayerSearch
          placeholder={ended ? 'Today’s Wordle is complete' : 'Type an IPL player name (e.g. Virat Kohli)...'}
          disabled={ended}
          onSelect={onSelectPlayer}
        />

        {(wordle.freeClues?.length ?? 0) > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 12,
              padding: '10px 12px',
              borderRadius: 'var(--radius)',
              background: 'rgba(245, 166, 35, 0.08)',
              border: '1px solid rgba(245, 166, 35, 0.28)',
              alignItems: 'center',
            }}
          >
            <span className="mono" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase' }}>
              Free Clues
            </span>
            {wordle.freeClues!.map((fc) => (
              <span key={fc.label} className="status-chip active" style={{ fontSize: '0.78rem' }}>
                <strong>{fc.label}:</strong>&nbsp;{fc.value}
              </span>
            ))}
            {!ended && wordle.guesses.length < 4 && (
              <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>
                (Next free clue after {wordle.guesses.length < 2 ? '2' : '4'} guesses)
              </span>
            )}
          </div>
        )}

        {(deduction.confirmed.length > 0 || deduction.ruledOut.length > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12, alignItems: 'center' }}>
            {deduction.confirmed.map(([k, v]) => (
              <span key={k} className="status-chip won">
                {k}: {v}
              </span>
            ))}
            {deduction.ruledOut.map((v) => (
              <span key={v} className="status-chip">
                Not {v}
              </span>
            ))}
          </div>
        )}

        {ended && (
          <div
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 'var(--radius)',
              border: `1px solid ${wordle.status === 'won' ? 'var(--exact-edge)' : 'var(--danger)'}`,
              background: wordle.status === 'won' ? 'rgba(22,163,74,0.12)' : 'var(--danger-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div className="display" style={{ fontSize: '1.5rem' }}>
                {wordle.status === 'won'
                  ? `Solved in ${wordle.guesses.length}/${wordle.maxGuesses}`
                  : `Out of guesses — ${wordle.target?.name}`}
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--ink-2)' }}>
                {wordle.target?.name} · {wordle.target?.country} · {wordle.target?.role} · {wordle.target?.team} ·{' '}
                {wordle.target?.matches} caps
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" type="button" onClick={onShare}>
                <ShareIcon size={15} /> Share Result
              </button>
              <button className="btn btn-primary" type="button" onClick={onNewGame}>
                <RefreshIcon size={15} /> Play New Game
              </button>
            </div>
          </div>
        )}

        <div className="wordle-board">
          <div className="wordle-head">
            <span>PLAYER</span>
            <span>NATION</span>
            <span>TEAM</span>
            <span>ROLE</span>
            <span>DEBUT</span>
            <span>TITLES</span>
            <span>MATCHES</span>
          </div>
          {Array.from({ length: wordle.maxGuesses }).map((_, idx) => {
            const g = wordle.guesses[idx];
            if (!g) {
              return (
                <div key={`empty-${idx}`} className="wordle-row">
                  <div className="wordle-name-cell" style={{ background: 'rgba(255,255,255,0.02)', borderColor: 'rgba(255,255,255,0.08)' }} />
                  <div className="wordle-tile empty" />
                  <div className="wordle-tile empty" />
                  <div className="wordle-tile empty" />
                  <div className="wordle-tile empty" />
                  <div className="wordle-tile empty" />
                  <div className="wordle-tile empty" />
                </div>
              );
            }
            const isNew = idx === wordle.guesses.length - 1 && wordle.guesses.length > prevCount;
            const p = g.player;
            const c = g.clue;
            const isSolvedRow = wordle.status === 'won' && idx === wordle.guesses.length - 1;
            return (
              <div key={`${p.id}-${idx}`} className={`wordle-row ${isNew ? 'is-new' : ''}`}>
                <div className={`wordle-name-cell ${isSolvedRow ? 'exact-player' : ''}`}>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{p.name}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>{p.team} · {p.role}</div>
                </div>
                <ClueTile clue={c.nation}>
                  <span style={{ fontSize: p.flag ? '1.55rem' : '0.82rem', lineHeight: 1 }} title={p.country}>
                    {p.flag || p.country}
                  </span>
                </ClueTile>
                <ClueTile clue={c.team}>
                  <TeamLogo code={p.team} size={36} />
                </ClueTile>
                <ClueTile label={p.role} clue={c.role} />
                <ClueTile label={String(p.debut)} clue={c.debut} isDir />
                <ClueTile label={String(p.titles)} clue={c.titles} isDir />
                <ClueTile label={String(p.matches)} clue={c.matches} isDir />
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
