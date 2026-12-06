'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';
import { PlayerSearch } from '@/components/PlayerSearch';
import { copyShareText, formatPathShare } from '@/lib/share';

export default function PathPage() {
  const { handleEnvelope, toast } = useApp();
  const [state, setState] = useState<any>(null);
  const [rushMode, setRushMode] = useState(false);
  const [rushPhase, setRushPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [rushSeconds, setRushSeconds] = useState(60);
  const [rushSolved, setRushSolved] = useState(0);
  const [rushBest, setRushBest] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const mode = params?.get('mode');
    if (mode === 'rush') setRushMode(true);
    try {
      const saved = Number(localStorage.getItem('stumped_path_rush_best') || '0');
      if (saved > 0) setRushBest(saved);
    } catch {
      /* ignore storage errors */
    }
    api.path().then(async (res) => {
      if (mode === 'infinite' && res.state?.status !== 'playing') {
        const next = await api.pathNew();
        setState(next.state);
        handleEnvelope(next);
        return;
      }
      setState(res.state);
      handleEnvelope(res);
    });
  }, [handleEnvelope]);

  useEffect(() => {
    if (rushPhase !== 'running') return;
    timerRef.current = setInterval(() => {
      setRushSeconds((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          setRushPhase('done');
          sfx.roar();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [rushPhase]);

  useEffect(() => {
    if (rushPhase === 'done' && rushSolved > rushBest) {
      setRushBest(rushSolved);
      try {
        localStorage.setItem('stumped_path_rush_best', String(rushSolved));
      } catch {
        /* ignore */
      }
    }
  }, [rushBest, rushPhase, rushSolved]);

  async function startRush() {
    const res = await api.pathNew();
    setState(res.state);
    handleEnvelope(res);
    setRushSolved(0);
    setRushSeconds(60);
    setRushPhase('running');
    sfx.click();
  }

  async function skipRush() {
    if (rushPhase !== 'running') return;
    const res = await api.pathNew();
    setState(res.state);
    handleEnvelope(res);
    sfx.click();
  }

  if (!state) return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading Franchise Path...</div>;
  const ended = state.status !== 'playing';
  const inputDisabled = rushMode ? rushPhase !== 'running' : ended;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {rushMode ? 'Franchise Path Rush' : 'Franchise Path'}{' '}
            {!rushMode && state.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{state.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            {rushMode
              ? '60 seconds on the clock — decode as many IPL franchise timelines as you can.'
              : 'Identify the IPL cricketer from their career franchise timeline.'}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {!rushMode && (
            <div className="mono" style={{ fontSize: '0.9rem' }}>
              Misses: <strong style={{ color: 'var(--accent)' }}>{state.misses.length}/{state.maxMisses}</strong>
            </div>
          )}
          <button
            type="button"
            className={`btn ${rushMode ? '' : 'btn-ghost'}`}
            onClick={() => {
              if (timerRef.current) clearInterval(timerRef.current);
              setRushPhase('idle');
              setRushMode((v) => !v);
              sfx.click();
            }}
          >
            {rushMode ? 'Switch to Daily' : '60s Path Rush'}
          </button>
        </div>
      </div>

      {rushMode && (
        <div className="rush-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 700 }}>
              Time: <span style={{ color: rushSeconds <= 10 ? '#FCA5A5' : 'var(--accent)' }}>{rushSeconds}s</span>
            </div>
            <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Decoded: <span style={{ color: 'var(--exact-edge)' }}>{rushSolved}</span>
            </div>
            {rushBest > 0 && (
              <div className="mono" style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
                Best: {rushBest}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {rushPhase === 'running' ? (
              <button type="button" className="btn" onClick={skipRush}>
                Skip Player →
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={startRush}>
                {rushPhase === 'done' ? 'Play Rush Again' : 'Start 60s Rush'}
              </button>
            )}
            {rushPhase === 'done' && (
              <button
                type="button"
                className="btn"
                onClick={() => copyShareText(`STUMPED Path Rush · ${rushSolved} careers decoded in 60s!`, toast)}
              >
                Share Rush
              </button>
            )}
          </div>
        </div>
      )}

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
          placeholder={
            rushMode
              ? rushPhase === 'running'
                ? 'Name the cricketer fast...'
                : 'Click Start 60s Rush above to begin'
              : ended
                ? 'Round complete'
                : 'Name the cricketer...'
          }
          disabled={inputDisabled}
          onSelect={async (player) => {
            try {
              const res = await api.pathGuess(player.id);
              handleEnvelope(res);
              if (rushMode && rushPhase === 'running') {
                if (res.result?.correct) {
                  setRushSolved((n) => n + 1);
                  sfx.success();
                  const next = await api.pathNew();
                  setState(next.state);
                  handleEnvelope(next);
                } else if (res.state?.status !== 'playing') {
                  sfx.error();
                  toast(`Answer was ${res.state?.target?.name || 'revealed'} — next player!`, 'error');
                  const next = await api.pathNew();
                  setState(next.state);
                  handleEnvelope(next);
                } else {
                  setState(res.state);
                  sfx.error();
                }
                return;
              }
              setState(res.state);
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

        {!rushMode && ended && (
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
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={() => copyShareText(formatPathShare(state), toast)}>
                Share Result
              </button>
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
          </div>
        )}
      </div>
    </>
  );
}
