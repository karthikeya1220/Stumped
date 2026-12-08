'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { sfx } from '@/lib/audio';
import type { BlitzState } from '@/lib/types';

const STAT_LABELS: Record<BlitzState['stat'], string> = {
  sixes: 'IPL Career Sixes',
  runs: 'IPL Career Runs',
  wickets: 'IPL Career Wickets',
  matches: 'IPL Matches Played',
};

export default function BlitzPage() {
  const { toast, handleEnvelope } = useApp();
  const [state, setState] = useState<BlitzState | null>(null);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .blitz()
      .then((data) => {
        handleEnvelope(data);
        setState(data.state);
        setSecondsLeft(data.state.seconds);
      })
      .catch((err) => setError((err as Error).message));
  }, [handleEnvelope]);

  useEffect(() => {
    if (!state || state.finished) return;
    setSecondsLeft(state.seconds);
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          void handleGuess('timeout');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.streak, state?.finished, state?.left?.id, state?.right?.id]);

  async function handleStart(variant: 'mixed' | 'sixes') {
    sfx.click();
    setBusy(true);
    try {
      const res = await api.blitzStart(variant);
      handleEnvelope(res);
      setState(res.state);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleGuess(guess: 'higher' | 'lower' | 'timeout') {
    if (busy || !state || state.finished) return;
    if (guess !== 'timeout') sfx.click();
    setBusy(true);
    try {
      const res = await api.blitzGuess(guess);
      handleEnvelope(res);
      setState(res.state);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSecondChance() {
    sfx.click();
    setBusy(true);
    try {
      const res = await api.blitzChance();
      handleEnvelope(res);
      setState(res.state);
      if (res.notice) toast(res.notice, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="panel" style={{ padding: 24 }}>{error}</div>;
  if (!state) return <div className="panel" style={{ padding: 24 }}>Loading 10s Blitz...</div>;

  const pct = Math.max(0, Math.min(100, (secondsLeft / state.seconds) * 100));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h1 className="display" style={{ margin: 0 }}>⚡ 10s Higher or Out</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--ink-2)', fontSize: 14 }}>
              Call Higher or Lower within 10 seconds. Mixed mode rotates stats every 5 streak!
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn ${state.variant === 'mixed' ? 'btn-primary' : 'btn-secondary'}`}
              disabled={busy}
              onClick={() => void handleStart('mixed')}
            >
              Mixed Stats
            </button>
            <button
              type="button"
              className={`btn ${state.variant === 'sixes' ? 'btn-primary' : 'btn-secondary'}`}
              disabled={busy}
              onClick={() => void handleStart('sixes')}
            >
              Pure Sixes
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
          <div>
            <span className="status-chip active">{STAT_LABELS[state.stat]}</span>
          </div>
          <div style={{ display: 'flex', gap: 16, fontSize: 14 }}>
            <span>Streak: <strong>{state.streak}</strong></span>
            <span style={{ color: 'var(--ink-2)' }}>Best: <strong>{state.bestStreak}</strong></span>
          </div>
        </div>

        <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.08)', marginTop: 12, overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${pct}%`,
              background: secondsLeft <= 3 ? '#f87171' : '#34d399',
              transition: 'width 0.9s linear',
            }}
          />
        </div>
        <div style={{ textAlign: 'right', fontSize: 12, color: secondsLeft <= 3 ? '#f87171' : 'var(--ink-2)', marginTop: 4 }}>
          ⏱ {secondsLeft}s
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <section className="panel" style={{ padding: 24, textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: 'var(--ink-2)', textTransform: 'uppercase' }}>
            {state.left.flag} {state.left.team} · {state.left.role}
          </div>
          <h2 className="display" style={{ margin: '8px 0', fontSize: 28 }}>{state.left.name}</h2>
          <div className="display" style={{ fontSize: 44, color: '#fbbf24' }}>{state.left.value ?? 0}</div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{STAT_LABELS[state.stat]}</div>
        </section>

        <section className="panel" style={{ padding: 24, textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: 'var(--ink-2)', textTransform: 'uppercase' }}>
            {state.right.flag} {state.right.team} · {state.right.role}
          </div>
          <h2 className="display" style={{ margin: '8px 0', fontSize: 28 }}>{state.right.name}</h2>
          <div className="display" style={{ fontSize: 44, color: state.finished ? '#f87171' : '#34d399' }}>
            {state.finished ? (state.right.value ?? 0) : '???'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{STAT_LABELS[state.stat]}</div>
        </section>
      </div>

      {!state.finished ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '16px 20px', fontSize: 18 }}
            disabled={busy}
            onClick={() => void handleGuess('higher')}
          >
            ▲ Higher
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '16px 20px', fontSize: 18 }}
            disabled={busy}
            onClick={() => void handleGuess('lower')}
          >
            ▼ Lower
          </button>
        </div>
      ) : (
        <section className="panel" style={{ padding: 24, textAlign: 'center' }}>
          <h2 className="display" style={{ margin: '0 0 8px' }}>
            {state.timedOut ? '⏱ Time Out!' : '💥 Out!'} Final Streak: {state.streak}
          </h2>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleSecondChance()}>
              {state.freeChances > 0
                ? '❤️ Free Second Chance'
                : `❤️ Second Chance (${state.secondChanceCost} CR)`}
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void handleStart(state.variant)}>
              Play Again
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
