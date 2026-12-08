'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { sfx } from '@/lib/audio';
import { shareOrDownloadXiCard } from '@/lib/xiCard';
import type { AuctionState } from '@/lib/types';

const FRANCHISES = ['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'];

function formatLakhs(l: number) {
  if (l < 100) return `₹${l} L`;
  const cr = l / 100;
  return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
}

export default function AuctionPage() {
  const { toast, handleEnvelope } = useApp();
  const [state, setState] = useState<AuctionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFranchise, setSelectedFranchise] = useState('CSK');
  const [selectedVariant, setSelectedVariant] = useState<'sixes' | 'season'>('sixes');
  const [maxIndex, setMaxIndex] = useState(2);
  const [goingTick, setGoingTick] = useState(0);

  useEffect(() => {
    api
      .auction()
      .then((data) => {
        handleEnvelope(data);
        setState(data.state);
        setSelectedFranchise(data.state.franchise);
        setSelectedVariant(data.state.variant);
      })
      .catch((err) => setError((err as Error).message));
  }, [handleEnvelope]);

  // Auto-hammer countdown when user holds the current bid
  useEffect(() => {
    if (!state?.lot || state.lot.holder !== 'you' || state.finished || state.rtm) {
      setGoingTick(0);
      return;
    }
    setGoingTick(0);
    const t1 = setTimeout(() => setGoingTick(1), 1000);
    const t2 = setTimeout(() => setGoingTick(2), 2000);
    const t3 = setTimeout(() => {
      void handlePass();
    }, 3000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.lot?.id, state?.lot?.price, state?.lot?.holder]);

  async function runAction(fn: () => Promise<{ state: AuctionState }>) {
    setBusy(true);
    try {
      const res = await fn();
      handleEnvelope(res as Parameters<typeof handleEnvelope>[0]);
      setState(res.state);
      setMaxIndex(2);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function handleStart(variant: 'sixes' | 'season', franchise: string) {
    sfx.click();
    setSelectedVariant(variant);
    setSelectedFranchise(franchise);
    void runAction(() => api.auctionStart(variant, franchise));
  }

  function handleBid(max?: number) {
    sfx.click();
    void runAction(() => api.auctionBid(max));
  }

  function handlePass() {
    sfx.click();
    return runAction(() => api.auctionPass());
  }

  function handleRtm(accept: boolean) {
    sfx.click();
    void runAction(() => api.auctionRtm(accept));
  }

  async function handleShare() {
    if (!state) return;
    try {
      const mode = await shareOrDownloadXiCard({
        title: `${state.franchise} Auction XI`,
        subtitle:
          state.variant === 'season' && state.season
            ? `16-0 Season · ${state.season.wins}-${state.season.losses}${state.season.wonFinal ? ' 🏆 Champions' : ''}`
            : `1111+ Chase · ${state.totalSixes} Sixes · ${formatLakhs(state.purse)} left`,
        entries: state.squad.map((p) => ({
          slotLabel: p.role,
          name: p.name,
          team: p.team,
          role: p.role,
          statText: state.variant === 'season' ? `OVR ${p.ovr}` : `${p.sixes ?? 0} sixes`,
        })),
        footer: `Purse left: ${formatLakhs(state.purse)} · stumped.app`,
        filename: `stumped-auction-${state.franchise.toLowerCase()}.png`,
      });
      toast(mode === 'shared' ? 'XI Card shared!' : 'XI Card downloaded!', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  if (error) return <div className="panel" style={{ padding: 24 }}>{error}</div>;
  if (!state) return <div className="panel" style={{ padding: 24 }}>Loading Auction Room...</div>;

  const ladder = state.bidLadder || [];
  const clampedIdx = Math.min(maxIndex, Math.max(0, ladder.length - 1));
  const bidUpToPrice = ladder[clampedIdx] ?? state.nextBid;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h1 className="display" style={{ margin: 0 }}>🔨 IPL Mega Auction</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--ink-2)', fontSize: 14 }}>
              Outbid 9 rival franchises with a ₹100 Cr purse. Assemble 11 players (max 4 overseas).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={selectedFranchise}
              onChange={(e) => handleStart(selectedVariant, e.target.value)}
              disabled={busy}
              className="btn btn-secondary"
              aria-label="Franchise"
            >
              {FRANCHISES.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <button
              type="button"
              className={`btn ${state.variant === 'sixes' ? 'btn-primary' : 'btn-secondary'}`}
              disabled={busy}
              onClick={() => handleStart('sixes', selectedFranchise)}
            >
              1111+ Sixes
            </button>
            <button
              type="button"
              className={`btn ${state.variant === 'season' ? 'btn-primary' : 'btn-secondary'}`}
              disabled={busy}
              onClick={() => handleStart('season', selectedFranchise)}
            >
              16-0 Season
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginTop: 16 }}>
          <div className="panel" style={{ padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-2)', textTransform: 'uppercase' }}>Purse</div>
            <div className="display" style={{ fontSize: 22 }}>{formatLakhs(state.purse)}</div>
          </div>
          <div className="panel" style={{ padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-2)', textTransform: 'uppercase' }}>Squad</div>
            <div className="display" style={{ fontSize: 22 }}>{state.squad.length}/{state.squadSize}</div>
          </div>
          <div className="panel" style={{ padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-2)', textTransform: 'uppercase' }}>Overseas</div>
            <div className="display" style={{ fontSize: 22 }}>{state.overseasCount}/{state.maxOverseas}</div>
          </div>
          <div className="panel" style={{ padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-2)', textTransform: 'uppercase' }}>
              {state.variant === 'sixes' ? 'Sixes' : 'RTM Left'}
            </div>
            <div className="display" style={{ fontSize: 22 }}>
              {state.variant === 'sixes' ? `${state.totalSixes}/${state.targetSixes}` : state.rtmLeft}
            </div>
          </div>
        </div>
      </section>

      {state.last && (
        <div className="panel" style={{ padding: '10px 16px', fontSize: 13, color: 'var(--ink-2)' }}>
          Last lot: <strong>{state.last.name}</strong> —{' '}
          {state.last.winner === 'you'
            ? `SOLD TO YOU (${state.franchise}) for ${formatLakhs(state.last.price)}!`
            : state.last.winner
              ? `Sold to ${state.last.winner} for ${formatLakhs(state.last.price)}`
              : 'UNSOLD'}
        </div>
      )}

      {state.rtm && (
        <section className="panel" style={{ padding: 20, border: '2px solid var(--gold, #fbbf24)' }}>
          <h2 className="display" style={{ margin: '0 0 8px' }}>⚡ Right to Match (RTM)</h2>
          <p style={{ margin: '0 0 12px', color: 'var(--ink-2)' }}>
            <strong>{state.rtm.winner}</strong> won <strong>{state.rtm.playerName}</strong> for{' '}
            <strong>{formatLakhs(state.rtm.price)}</strong>. Match the bid to sign them for {state.franchise}?
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleRtm(true)}>
              Use RTM ({formatLakhs(state.rtm.price)})
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleRtm(false)}>
              Decline
            </button>
          </div>
        </section>
      )}

      {state.lot && !state.finished && !state.rtm && (
        <section className="panel" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span className="status-chip active">Lot #{state.lotNumber} · {state.lot.role}</span>
            <span className="status-chip">{state.lot.flag} {state.lot.overseas ? 'Overseas' : 'Indian'}</span>
          </div>
          <h2 className="display" style={{ margin: '6px 0', fontSize: 32 }}>{state.lot.name}</h2>
          <p style={{ margin: '0 0 16px', color: 'var(--ink-2)', fontSize: 14 }}>
            Teams: {state.lot.teams.join(', ')} · {state.lot.matches} IPL matches
            {state.variant === 'season' ? ` · OVR ${state.lot.ovr}` : ' · Career Sixes: ???'}
          </p>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.04)', marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                {state.lot.holder ? `Current Bid (${state.lot.holder === 'you' ? 'YOU' : state.lot.holder})` : 'Base Price'}
              </div>
              <div className="display" style={{ fontSize: 28 }}>{formatLakhs(state.lot.price ?? state.lot.base)}</div>
            </div>
            {state.lot.holder === 'you' && (
              <span className="status-chip won">
                {goingTick === 0 ? 'Leading!' : goingTick === 1 ? 'Going once…' : 'Going twice…'}
              </span>
            )}
          </div>

          {state.blocked && (
            <p style={{ color: '#f87171', fontSize: 13, marginBottom: 12 }}>⚠️ {state.blocked}</p>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || Boolean(state.blocked) || state.lot.holder === 'you'}
              onClick={() => handleBid()}
            >
              {state.lot.holder === 'you' ? 'You Hold Bid' : `Bid ${formatLakhs(state.nextBid)}`}
            </button>

            {ladder.length > 1 && state.lot.holder !== 'you' && !state.blocked && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy || clampedIdx <= 0}
                  onClick={() => setMaxIndex((i) => Math.max(0, i - 1))}
                >
                  −
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => handleBid(bidUpToPrice)}
                >
                  Auto-Bid up to {formatLakhs(bidUpToPrice)}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy || clampedIdx >= ladder.length - 1}
                  onClick={() => setMaxIndex((i) => Math.min(ladder.length - 1, i + 1))}
                >
                  +
                </button>
              </div>
            )}

            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void handlePass()}>
              {state.lot.holder === 'you' ? 'Sign Now' : 'Pass'}
            </button>
          </div>
        </section>
      )}

      {state.finished && (
        <section className="panel" style={{ padding: 24 }}>
          <h2 className="display" style={{ margin: '0 0 8px' }}>
            {state.won ? '🏆 Auction Triumph!' : '🏏 Auction Complete'}
          </h2>
          {state.variant === 'season' && state.season ? (
            <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>
              Avg OVR {state.season.avgOvr} · Season Record: <strong>{state.season.wins}-{state.season.losses}</strong>{' '}
              {state.season.wonFinal ? '— IPL Champions!' : state.season.qualified ? '— Reached Playoffs' : '— Missed Playoffs'}
            </p>
          ) : (
            <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>
              Final Total: <strong>{state.totalSixes}</strong> / {state.targetSixes} Sixes · Purse left: {formatLakhs(state.purse)}
            </p>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => handleStart(selectedVariant, selectedFranchise)}>
              New Auction
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void handleShare()}>
              📸 Share XI Poster
            </button>
          </div>
        </section>
      )}

      <section className="panel" style={{ padding: 20 }}>
        <h3 className="display" style={{ margin: '0 0 12px' }}>Your Auction XI ({state.squad.length}/{state.squadSize})</h3>
        {state.squad.length === 0 ? (
          <p style={{ color: 'var(--ink-2)', margin: 0, fontSize: 14 }}>Win players on the block to build your squad.</p>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {state.squad.map((p, idx) => (
              <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                <span>
                  <strong>{idx + 1}. {p.name}</strong>{' '}
                  <span style={{ color: 'var(--ink-2)', fontSize: 12 }}>({p.role} · {p.team})</span>
                </span>
                <span style={{ fontSize: 13 }}>
                  {formatLakhs(p.paid ?? p.base)} · {state.variant === 'season' ? `OVR ${p.ovr}` : `${p.sixes ?? 0} sixes`}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
