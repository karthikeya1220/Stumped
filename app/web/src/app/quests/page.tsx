'use client';

import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';

export default function QuestsPage() {
  const { hub, handleEnvelope, toast } = useApp();
  const quests = hub?.quests || [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Quests</h1>
          <p className="page-subtitle">Three shared objectives rotated every IST midnight. Progress tracks automatically across modes.</p>
        </div>
      </div>

      <div className="panel">
        {quests.map((q: any) => (
          <div
            key={q.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              padding: 20,
              borderBottom: '1px solid var(--line)',
            }}
          >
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
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    try {
                      const res = await api.claimQuest(q.id);
                      handleEnvelope(res);
                      sfx.roar();
                      launchConfetti();
                    } catch (err: any) {
                      toast(err.message, 'error');
                    }
                  }}
                >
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
