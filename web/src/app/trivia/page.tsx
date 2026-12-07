'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { RefreshIcon } from '@/lib/icons';
import type { TriviaState } from '@/lib/types';

export default function TriviaPage() {
  const { handleEnvelope, toast } = useApp();
  const [trivia, setTrivia] = useState<TriviaState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.trivia();
      setTrivia(data.state);
      handleEnvelope(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Trivia');
    }
  }, [handleEnvelope]);

  useEffect(() => {
    load();
  }, [load]);

  const onAnswer = useCallback(
    async (choice: number) => {
      if (!trivia || trivia.status !== 'playing') return;
      try {
        const res = await api.triviaAnswer(trivia.index, choice);
        setTrivia(res.state);
        handleEnvelope(res);
        if (res.result?.correct) sfx.success();
        else sfx.error();
        if (res.result?.done) launchConfetti();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Answer failed', 'error');
      }
    },
    [trivia, handleEnvelope, toast],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (trivia?.status === 'playing') {
        const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
        const choice = map[e.key.toLowerCase()];
        if (choice !== undefined) onAnswer(choice);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [trivia, onAnswer]);

  if (error && !trivia) {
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

  if (!trivia) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading trivia...
      </div>
    );
  }

  const done = trivia.status !== 'playing';
  const currentQ = trivia.questions[trivia.index];
  const lastAns = trivia.answers[trivia.answers.length - 1];

  const onNewGame = async () => {
    try {
      const res = await api.triviaNew();
      setTrivia(res.state);
      handleEnvelope(res);
      sfx.click();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to start new trivia', 'error');
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Daily Dugout Trivia{' '}
            {trivia.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{trivia.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            10 IPL questions with streak multipliers. Answer accurately to climb the daily DP board.
          </p>
        </div>
        <div className="mono" style={{ fontSize: '0.9rem' }}>
          Score: <strong style={{ color: 'var(--accent)' }}>{trivia.score}</strong> · Streak:{' '}
          <strong>{trivia.streak}</strong>
        </div>
      </div>

      <div className="panel" style={{ padding: 24 }}>
        {done ? (
          <>
            <div style={{ textAlign: 'center', padding: '16px 0 24px' }}>
              <h2 className="display" style={{ margin: '0 0 8px', fontSize: '2.2rem' }}>
                Innings Complete — {trivia.score} pts
              </h2>
              <p style={{ color: 'var(--ink-2)', margin: '0 0 18px' }}>
                Best streak: {trivia.bestStreak} · Correct: {trivia.answers.filter((a) => a.correct).length}/
                {trivia.total}
              </p>
              <button className="btn btn-primary" type="button" onClick={onNewGame}>
                <RefreshIcon size={15} /> Play New Game
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {trivia.questions.map((q, idx) => {
                const ans = trivia.answers[idx];
                return (
                  <div
                    key={`q-${idx}`}
                    style={{
                      padding: 14,
                      borderRadius: 'var(--radius)',
                      background: 'var(--base)',
                      border: `1px solid ${ans?.correct ? 'var(--exact-edge)' : 'var(--danger)'}`,
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>
                      {idx + 1}. {q.q}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
                      Answer: <strong>{q.options[ans.answerIndex]}</strong> · {ans.explanation}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--sky)', fontWeight: 700 }}>
                Question {trivia.index + 1} of {trivia.total} · {currentQ.category}
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.3rem', lineHeight: 1.35 }}>{currentQ.q}</h2>
            <div className="trivia-options">
              {currentQ.options.map((opt, optIdx) => (
                <button key={`opt-${optIdx}`} type="button" className="trivia-option" onClick={() => onAnswer(optIdx)}>
                  <span className="option-key">{String.fromCharCode(65 + optIdx)}</span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>
            {lastAns && (
              <div
                style={{
                  marginTop: 16,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius)',
                  background: 'var(--base)',
                  border: '1px solid var(--line)',
                  fontSize: '0.86rem',
                  color: 'var(--ink-2)',
                }}
              >
                Previous:{' '}
                <strong style={{ color: lastAns.correct ? 'var(--exact-edge)' : '#FCA5A5' }}>
                  {lastAns.correct ? 'Correct' : 'Missed'}
                </strong>{' '}
                — {lastAns.explanation}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
