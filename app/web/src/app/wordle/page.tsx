'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';

function ClueTile({ label, clue, isDir = false, closeLabel }: { label: string; clue: any; isDir?: boolean; closeLabel?: string }) {
  const cls = clue.state === 'exact' ? 'tile-exact' : clue.state === 'close' ? 'tile-close' : 'tile-miss';
  return (
    <div className={`wordle-tile ${cls}`}>
      <span>{label}</span>
      {isDir && clue.dir === 'up' && <span className="tile-sub">↑ Higher</span>}
      {isDir && clue.dir === 'down' && <span className="tile-sub">↓ Lower</span>}
      {!isDir && clue.state === 'close' && closeLabel && <span className="tile-sub">{closeLabel}</span>}
    </div>
  );
}

export default function WordlePage() {
  const { handleEnvelope, toast } = useApp();
  const [state, setState] = useState<any>(null);

  useEffect(() => {
    const infinite = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'infinite';
    api.wordle().then(async (res) => {
      if (infinite && res.state?.status !== 'playing') {
        const next = await api.wordleNew();
        setState(next.state);
        handleEnvelope(next);
        return;
      }
      setState(res.state);
      handleEnvelope(res);
    });
  }, [handleEnvelope]);

  if (!state) return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading Wordle...</div>;
  const ended = state.status !== 'playing';

  const confirmed: Record<string, string> = {};
  const ruledOut = new Set<string>();
  for (const g of state.guesses) {
    if (g.clue.nation.state === 'exact') confirmed.Nation = g.player.country;
    else ruledOut.add(g.player.country);
    if (g.clue.role.state === 'exact') confirmed.Role = g.player.role;
    if (g.clue.team.state === 'exact') confirmed.Team = g.player.team;
    else if (g.clue.team.state === 'miss') ruledOut.add(g.player.team);
    if (g.clue.debut.state === 'exact') confirmed.Debut = String(g.player.debut);
    if (g.clue.titles.state === 'exact') confirmed.Titles = String(g.player.titles);
  }
  for (const h of state.hints || []) confirmed[h.label] = h.value;

  async function onGuess(player: any) {
    try {
      const res = await api.wordleGuess(player.id);
      setState(res.state);
      handleEnvelope(res);
      if (res.result?.correct) {
        sfx.roar();
        launchConfetti();
      } else if (res.state.status === 'lost') {
        sfx.error();
      } else {
        sfx.click();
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
            IPL Player Wordle{' '}
            {state.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{state.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            Guess the mystery cricketer in {state.maxGuesses} tries. Press / to search. Amber Team = target played for this franchise earlier.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="mono" style={{ fontSize: '0.9rem', color: 'var(--ink-2)' }}>
            Attempts left: <strong style={{ color: 'var(--accent)' }}>{state.attemptsLeft}/{state.maxGuesses}</strong>
          </div>
          {!ended && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  const res = await api.wordleHint();
                  setState(res.state);
                  handleEnvelope(res);
                  sfx.success();
                } catch (err: any) {
                  sfx.error();
                  toast(err.message, 'error');
                }
              }}
            >
              Scout Hint (30 CR)
            </button>
          )}
        </div>
      </div>

      <div className="panel" style={{ padding: 20 }}>
        <PlayerSearch
          placeholder={ended ? 'Round complete' : 'Type an IPL player name (e.g. Virat Kohli)...'}
          disabled={ended}
          onSelect={onGuess}
        />

        {(Object.keys(confirmed).length > 0 || ruledOut.size > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
            {Object.entries(confirmed).map(([k, v]) => (
              <span key={k} className="status-chip won">
                {k}: {v}
              </span>
            ))}
            {[...ruledOut].slice(0, 8).map((v) => (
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
                {state.status === 'won' ? `Solved in ${state.guesses.length}/${state.maxGuesses}` : `Out of guesses — ${state.target?.name}`}
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--ink-2)' }}>
                {state.target?.name} · {state.target?.country} · {state.target?.role} · {state.target?.team} · {state.target?.matches} caps
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const emojiRow = (c: any) =>
                    ['nation', 'role', 'team', 'debut', 'titles', 'matches']
                      .map((k) => (c[k].state === 'exact' ? '🟩' : c[k].state === 'close' ? '🟨' : '⬛'))
                      .join('');
                  const text =
                    `STUMPED Wordle (${state.day}) ${state.status === 'won' ? state.guesses.length : 'X'}/${state.maxGuesses}\n` +
                    state.guesses.map((g: any) => emojiRow(g.clue)).join('\n');
                  navigator.clipboard?.writeText(text);
                  toast('Match summary copied to clipboard', 'success');
                }}
              >
                Share Result
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await api.wordleNew();
                  setState(res.state);
                  handleEnvelope(res);
                  sfx.click();
                }}
              >
                Play New Game
              </button>
            </div>
          </div>
        )}

        <div className="wordle-board">
          <div className="wordle-head">
            <span>Player</span>
            <span>Nation</span>
            <span>Role</span>
            <span>Team</span>
            <span>Debut</span>
            <span>Titles</span>
            <span>Matches</span>
          </div>
          {state.guesses.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-3)', border: '1px dashed var(--line)', borderRadius: 'var(--radius)' }}>
              Search for any IPL cricketer above to start your innings.
            </div>
          ) : (
            state.guesses.map((g: any) => (
              <div key={g.player.id} className="wordle-row">
                <div className="wordle-name-cell">
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{g.player.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>{g.player.role}</div>
                </div>
                <ClueTile label={g.player.country} clue={g.clue.nation} />
                <ClueTile label={g.player.role} clue={g.clue.role} />
                <ClueTile label={g.player.team} clue={g.clue.team} closeLabel="Former" />
                <ClueTile label={String(g.player.debut)} clue={g.clue.debut} isDir />
                <ClueTile label={String(g.player.titles)} clue={g.clue.titles} isDir />
                <ClueTile label={String(g.player.matches)} clue={g.clue.matches} isDir />
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
