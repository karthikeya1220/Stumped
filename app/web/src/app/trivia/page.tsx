'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';
import { copyShareText, formatTriviaShare } from '@/lib/share';

export default function TriviaPage() {
  const { handleEnvelope, toast } = useApp();
  const [state, setState] = useState<any>(null);

  useEffect(() => {
    api.trivia().then((res) => {
      setState(res.state);
      handleEnvelope(res);
    });
  }, [handleEnvelope]);

  const answer = useCallback(
    async (choice: number) => {
      if (!state || state.status !== 'playing') return;
      try {
        const res = await api.triviaAnswer(state.index, choice);
        setState(res.state);
        handleEnvelope(res);
        if (res.result?.correct) sfx.success();
        else sfx.error();
        if (res.result?.done) launchConfetti();
      } catch (err: any) {
        toast(err.message, 'error');
      }
    },
    [handleEnvelope, state, toast],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!state || state.status !== 'playing') return;
      const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      const c = map[e.key.toLowerCase()];
      if (c !== undefined) answer(c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, state]);

  if (!state) return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading Trivia...</div>;
  const done = state.status !== 'playing';
  const currentQ = state.questions[state.index];
  const lastAns = state.answers[state.answers.length - 1];

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Daily Dugout Trivia{' '}
            {state.round > 1 && (
              <span className="status-chip active" style={{ verticalAlign: 'middle', marginLeft: 8 }}>
                Round #{state.round}
              </span>
            )}
          </h1>
          <p className="page-subtitle">10 IPL questions with streak multipliers. Press A–D or 1–4 to answer.</p>
        </div>
        <div className="mono" style={{ fontSize: '0.9rem' }}>
          Score: <strong style={{ color: 'var(--accent)' }}>{state.score}</strong> · Streak: <strong>{state.streak}</strong>
        </div>
      </div>

      <div className="panel" style={{ padding: 24 }}>
        {done ? (
          <>
            <div style={{ textAlign: 'center', padding: '16px 0 24px' }}>
              <h2 className="display" style={{ margin: '0 0 8px', fontSize: '2.2rem' }}>
                Innings Complete — {state.score} pts
              </h2>
              <p style={{ color: 'var(--ink-2)', margin: '0 0 18px' }}>
                Best streak: {state.bestStreak} · Correct: {state.answers.filter((a: any) => a.correct).length}/{state.total}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn" onClick={() => copyShareText(formatTriviaShare(state), toast)}>
                  Share Result
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    const res = await api.triviaNew();
                    setState(res.state);
                    handleEnvelope(res);
                    sfx.click();
                  }}
                >
                  Play New Game
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {state.questions.map((q: any, idx: number) => {
                const ans = state.answers[idx];
                return (
                  <div
                    key={q.id}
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
            <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--sky)', fontWeight: 700, marginBottom: 12 }}>
              Question {state.index + 1} of {state.total} · {currentQ.category}
            </div>
            <h2 style={{ margin: 0, fontSize: '1.3rem', lineHeight: 1.35 }}>{currentQ.q}</h2>
            <div className="trivia-options">
              {currentQ.options.map((opt: string, optIdx: number) => (
                <button key={optIdx} type="button" className="trivia-option" onClick={() => answer(optIdx)}>
                  <span className="option-key">{String.fromCharCode(65 + optIdx)}</span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>
            {lastAns && (
              <div style={{ marginTop: 16, padding: '12px 14px', borderRadius: 'var(--radius)', background: 'var(--base)', border: '1px solid var(--line)', fontSize: '0.86rem', color: 'var(--ink-2)' }}>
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
