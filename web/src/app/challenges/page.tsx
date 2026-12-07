'use client';

import React, { useEffect } from 'react';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';

export default function ChallengesPage() {
  const { hub, hubError, refreshHub, handleEnvelope, toast } = useApp();

  useEffect(() => {
    refreshHub();
  }, [refreshHub]);

  if (hubError && !hub) {
    return (
      <div className="panel" style={{ padding: 32 }}>
        <h2 className="display" style={{ margin: '0 0 8px' }}>
          Could not load view
        </h2>
        <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>{hubError}</p>
        <button className="btn btn-primary" type="button" onClick={refreshHub}>
          Retry
        </button>
      </div>
    );
  }

  if (!hub) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading challenges...
      </div>
    );
  }

  const onClaim = async (id: string) => {
    try {
      const res = await api.claimQuest(id);
      handleEnvelope(res);
      sfx.roar();
      launchConfetti();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Claim failed', 'error');
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Quests</h1>
          <p className="page-subtitle">
            Three shared objectives rotated every IST midnight. Progress tracks automatically across modes.
          </p>
        </div>
      </div>

      <div className="panel">
        {hub.quests.map((q) => (
          <div key={q.id} className="quest-row">
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{q.title}</div>
              <div style={{ fontSize: '0.88rem', color: 'var(--ink-2)', marginTop: 2 }}>{q.desc}</div>
              <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent)', marginTop: 6 }}>
                Reward: +{q.rewards.dp} DP · +{q.rewards.coins} CR · +{q.rewards.xp} XP
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="mono" style={{ fontSize: '0.88rem', color: 'var(--ink-2)' }}>
                {q.progress}/{q.target}
              </span>
              {q.claimed ? (
                <span className="status-chip won">Claimed</span>
              ) : q.ready ? (
                <button type="button" className="btn btn-primary" onClick={() => onClaim(q.id)}>
                  Claim
                </button>
              ) : (
                <span className="status-chip">In Progress</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
