'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { shareResult } from '@/lib/share';
import { shareOrDownloadXiCard } from '@/lib/xiCard';
import { RefreshIcon, ShareIcon, TeamPill } from '@/lib/icons';
import type { Envelope, TitleRunState } from '@/lib/types';

const REEL_TEAMS = ['CSK 2011', 'MI 2020', 'RCB 2016', 'KKR 2024', 'SRH 2016', 'RR 2008', 'GT 2022'];

export default function TitleRunPage() {
  const { handleEnvelope, toast } = useApp();
  const [tr, setTr] = useState<TitleRunState | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [spinLabel, setSpinLabel] = useState('SPINNING...');
  const [simShown, setSimShown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const spinTickerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simEnvelopeRef = useRef<(Envelope & { state: TitleRunState }) | null>(null);

  const clearTimers = useCallback(() => {
    if (spinTickerRef.current) {
      clearInterval(spinTickerRef.current);
      spinTickerRef.current = null;
    }
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.titlerun();
      setTr(data.state);
      setSelectedCandidate(data.state.current?.candidates?.[0]?.playerId ?? null);
      handleEnvelope(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Title Run');
    }
  }, [handleEnvelope]);

  useEffect(() => {
    load();
  }, [load]);

  if (error && !tr) {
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

  if (!tr) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>
        Loading titlerun...
      </div>
    );
  }

  const allFilled = tr.slots.every((s) => s.card !== null);
  const filledCount = tr.slots.filter((s) => s.card !== null).length;
  const m = tr.metrics || {
    baseOvr: 0,
    fitBonus: 0,
    chemistryBonus: 0,
    captainBonus: 0,
    totalOvr: 0,
    chemistryPairs: [],
    fitCount: 0,
  };

  const candidates = tr.current?.candidates || [];
  const activeCandidate = candidates.find((c) => c.playerId === selectedCandidate) || candidates[0] || null;

  const totalMatches = tr.results?.log?.length || 0;
  const shownCount = simShown === null ? totalMatches : Math.min(totalMatches, simShown);
  const simAnimating = Boolean(tr.results && simShown !== null && simShown < totalMatches);
  const visibleLog = tr.results ? tr.results.log.slice(0, shownCount) : [];
  const liveWins = visibleLog.filter((x) => x.won).length;
  const liveLosses = visibleLog.length - liveWins;

  const onSpin = async () => {
    try {
      setSpinning(true);
      let step = 0;
      spinTickerRef.current = setInterval(() => {
        setSpinLabel(REEL_TEAMS[step % REEL_TEAMS.length]);
        sfx.click();
        step += 1;
      }, 75);

      const res = await api.titlerunSpin();
      setTimeout(() => {
        if (spinTickerRef.current) {
          clearInterval(spinTickerRef.current);
          spinTickerRef.current = null;
        }
        setSpinning(false);
        setTr(res.state);
        setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      }, 420);
    } catch (err) {
      if (spinTickerRef.current) {
        clearInterval(spinTickerRef.current);
        spinTickerRef.current = null;
      }
      setSpinning(false);
      toast(err instanceof Error ? err.message : 'Spin failed', 'error');
    }
  };

  const onBoost = async () => {
    try {
      const res = await api.titlerunBoost();
      setTr(res.state);
      handleEnvelope(res);
      sfx.success();
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Boost failed', 'error');
    }
  };

  const onAssign = async (slotIdx: number) => {
    if (spinning || !activeCandidate) return;
    try {
      const res = await api.titlerunAssign(slotIdx, activeCandidate.playerId);
      setTr(res.state);
      setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      sfx.success();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Assign failed', 'error');
    }
  };

  const onCaptain = async (e: React.MouseEvent, slotIdx: number) => {
    e.stopPropagation();
    try {
      const res = await api.titlerunCaptain(slotIdx);
      setTr(res.state);
      sfx.click();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Captain update failed', 'error');
    }
  };

  const onSimulate = async () => {
    try {
      const res = await api.titlerunSimulate();
      simEnvelopeRef.current = res;
      setTr(res.state);
      setSimShown(1);

      const total = res.state.results?.log?.length || 14;
      let current = 1;
      simTimerRef.current = setInterval(() => {
        current += 1;
        if (current >= total) {
          if (simTimerRef.current) {
            clearInterval(simTimerRef.current);
            simTimerRef.current = null;
          }
          setSimShown(null);
          handleEnvelope(res);
          if (res.state.results?.wonFinal) {
            sfx.roar();
            launchConfetti();
          }
          return;
        }
        setSimShown(current);
        sfx.click();
      }, 130);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Simulation failed', 'error');
    }
  };

  const onSkipSim = () => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimShown(null);
    if (simEnvelopeRef.current) {
      handleEnvelope(simEnvelopeRef.current);
      simEnvelopeRef.current = null;
    }
    if (tr.results?.wonFinal) {
      sfx.roar();
      launchConfetti();
    }
  };

  const onShare = async () => {
    if (!tr.results) return;
    const outcome = tr.results.wonFinal ? 'IPL Champions' : tr.results.qualified ? 'Playoffs' : 'League Stage';
    const capName = tr.slots[tr.captainSlot]?.card?.name || '';
    const line =
      `Stumped Title Run Dynasty · ${tr.results.wins}W-${tr.results.losses}L (${outcome})\nCap: ${capName}\n` +
      tr.results.log.map((x) => (x.won ? '🟩' : '🟥')).join('');
    const mode = await shareResult('Stumped Title Run Dynasty', line);
    if (mode === 'copied') toast('Dynasty scorecard copied to clipboard', 'success');
  };

  const onPosterShare = async () => {
    if (!tr.results) return;
    try {
      const outcome = tr.results.wonFinal ? '🏆 IPL Champions' : tr.results.qualified ? 'Playoffs' : 'League Stage';
      const mode = await shareOrDownloadXiCard({
        title: 'Title Run Dynasty XI',
        subtitle: `${tr.results.wins}W-${tr.results.losses}L · ${outcome} · NRR ${tr.results.nrr}`,
        entries: tr.slots
          .filter((s) => s.card)
          .map((s, idx) => ({
            slotLabel: s.name,
            name: s.card!.name,
            team: s.card!.team,
            role: s.card!.role,
            isCaptain: idx === tr.captainSlot,
            statText: s.card!.sixes !== undefined ? `${s.card!.sixes} sixes` : undefined,
          })),
        footer: `Total Sixes: ${tr.metrics?.totalSixes ?? '—'} · stumped.app`,
        filename: 'stumped-title-run-xi.png',
      });
      toast(mode === 'shared' ? 'XI Poster shared!' : 'XI Poster downloaded!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Poster export failed', 'error');
    }
  };

  const onWildcard = async (kind: 'reroll' | 'scout' | 'swap', slot?: number) => {
    try {
      const res = await api.titlerunWildcard(kind, slot);
      setTr(res.state);
      setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      sfx.success();
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Wildcard failed', 'error');
    }
  };

  const onImpact = async () => {
    try {
      const res = await api.titlerunImpact();
      setTr(res.state);
      sfx.success();
      toast(`Impact Sub drafted: ${res.state.impactPlayer?.name ?? '12th Man'} (+2 OVR)`, 'success');
    } catch (err) {
      sfx.error();
      toast(err instanceof Error ? err.message : 'Impact Player failed', 'error');
    }
  };

  const onReset = async () => {
    try {
      clearTimers();
      const res = await api.titlerunReset();
      setTr(res.state);
      setSimShown(null);
      setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      sfx.click();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Reset failed', 'error');
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Title Run Dynasty</h1>
          <p className="page-subtitle">
            Spin the reel to land on an IPL franchise &amp; season, pick a player from that squad, and build a 14-0
            Playing XI.
          </p>
        </div>
        <button className="btn btn-ghost" type="button" onClick={onReset}>
          <RefreshIcon size={15} /> New XI Draft
        </button>
      </div>

      <div className="titlerun-layout">
        <div className="panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, alignSelf: 'start' }}>
          <div className="era-reel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
                Franchise &amp; Season Reel
              </span>
              {tr.current && !spinning && (
                <span className={`status-chip ${tr.current.champion ? 'won' : ''}`}>
                  {tr.current.champion ? 'Champion Season' : 'Contender'}
                </span>
              )}
            </div>
            {spinning ? (
              <div className="display" style={{ fontSize: '2.4rem', color: 'var(--accent)', padding: '18px 0' }}>
                {spinLabel}
              </div>
            ) : tr.current ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <TeamPill code={tr.current.team} />
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--sky)', fontSize: '1rem' }}>
                    {tr.current.year}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 10 }}>
                  Pick 1 player from {tr.current.label}:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
                  {candidates.map((c) => {
                    const selected = activeCandidate?.playerId === c.playerId;
                    return (
                      <button
                        key={c.playerId}
                        type="button"
                        className={`era-slot ${selected ? 'filled' : ''}`}
                        style={{
                          padding: '8px 10px',
                          borderColor: selected ? 'var(--accent)' : 'var(--line)',
                          background: selected ? 'var(--accent-soft)' : 'var(--surface)',
                        }}
                        onClick={() => {
                          setSelectedCandidate(c.playerId);
                          sfx.click();
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink)' }}>{c.name}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>
                            {c.role} · {c.country}
                            {c.rating !== undefined ? ` · OVR ${c.rating}` : ''}
                            {c.sixes !== undefined ? ` · ${c.sixes} sixes` : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div style={{ color: 'var(--ink-3)', padding: '16px 0' }}>Playing XI Complete (11/11)</div>
            )}
          </div>

          <button
            className="btn"
            type="button"
            disabled={tr.rerolls <= 0 || Boolean(tr.results) || allFilled || spinning}
            onClick={onSpin}
          >
            Spin Reel ({tr.rerolls} re-rolls left)
          </button>

          {!tr.results && !allFilled && (
            <button className="btn btn-ghost" type="button" onClick={onBoost}>
              Buy +3 Re-rolls (25 CR)
            </button>
          )}

          {!tr.results && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={!tr.wildcards?.reroll || !tr.current}
                onClick={() => void onWildcard('reroll')}
                title="Free Wildcard Reroll"
              >
                🔄 Reroll
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={!tr.wildcards?.scout || !tr.current || tr.revealed}
                onClick={() => void onWildcard('scout')}
                title="Reveal hidden OVR & Sixes"
              >
                👁 Scout
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={Boolean(tr.impactPlayer)}
                onClick={() => void onImpact()}
                title="Draft 12th Man (+2 OVR)"
              >
                ⚡ Impact
              </button>
            </div>
          )}

          {tr.impactPlayer && (
            <div style={{ fontSize: '0.78rem', color: 'var(--accent)', textAlign: 'center', fontWeight: 700 }}>
              ⚡ Impact Sub: {tr.impactPlayer.name} (+2 OVR)
            </div>
          )}

          {tr.results && (
            <button className="btn btn-ghost" type="button" onClick={() => void onPosterShare()}>
              📸 Share XI Poster
            </button>
          )}

          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius)',
              background: 'var(--base)',
              border: '1px solid var(--line)',
              display: 'grid',
              gridTemplateColumns: 'repeat(2,1fr)',
              gap: 8,
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)' }}>Role Fit</div>
              <div className="mono" style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--exact-edge)' }}>
                {m.fitCount || 0}/11
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)' }}>Chemistry Links</div>
              <div className="mono" style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--sky)' }}>
                {(m.chemistryPairs || []).length}
              </div>
            </div>
          </div>

          <button
            className="btn btn-primary"
            type="button"
            disabled={!allFilled || Boolean(tr.results)}
            onClick={onSimulate}
          >
            Simulate 14-Match Season ({filledCount}/11)
          </button>
        </div>

        <div className="panel" style={{ padding: 20 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <h2 className="display" style={{ margin: 0, fontSize: '1.55rem' }}>
              Playing XI ({filledCount}/11)
            </h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {m.chemistryPairs.length > 0 ? (
                m.chemistryPairs.map((p) => (
                  <span key={p.team} className="status-chip won">
                    {p.team} ×{p.count}
                  </span>
                ))
              ) : (
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
                  Stack same-team players for Chemistry
                </span>
              )}
            </div>
          </div>

          <div className="era-slots">
            {tr.slots.map((slot, idx) => {
              const isCap = tr.captainSlot === idx;
              const currentFits = Boolean(activeCandidate && !slot.card && slot.roles.includes(activeCandidate.role));
              const cardFits = Boolean(slot.card && slot.roles.includes(slot.card.role));
              const clickable = !slot.card && !tr.results;
              return (
                <div
                  key={`${slot.name}-${idx}`}
                  className={`era-slot ${slot.card ? 'filled' : ''}`}
                  style={{
                    padding: '10px 12px',
                    cursor: clickable ? 'pointer' : 'default',
                    borderColor: currentFits ? 'var(--sky)' : undefined,
                  }}
                  onClick={clickable ? () => onAssign(idx) : undefined}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
                        {idx + 1}.
                      </span>
                      <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{slot.name}</span>
                      {isCap && <span className="status-chip active">CAP</span>}
                      {cardFits && <span className="status-chip won">Fit</span>}
                      {currentFits && (
                        <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--sky)' }}>
                          Role Fit
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: 2 }}>
                      {slot.card ? (
                        <>
                          <strong>{slot.card.name}</strong> · {slot.card.role}
                        </>
                      ) : activeCandidate ? (
                        <>
                          Lock <strong>{activeCandidate.name}</strong> here
                        </>
                      ) : (
                        `Preferred: ${slot.roles.join(' / ')}`
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {slot.card ? (
                      <>
                        <TeamPill code={slot.card.team} />
                        <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>
                          {slot.card.year}
                        </span>
                        {!tr.results && !isCap && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: '3px 7px', fontSize: '0.72rem' }}
                            onClick={(e) => onCaptain(e, idx)}
                          >
                            Cap
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>
                        Lock Here
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {tr.results && (
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <h3
                  className="display"
                  style={{
                    margin: 0,
                    fontSize: '1.75rem',
                    color: simAnimating
                      ? 'var(--sky)'
                      : tr.results.wonFinal
                        ? 'var(--accent)'
                        : tr.results.qualified
                          ? 'var(--sky)'
                          : '#FCA5A5',
                  }}
                >
                  {simAnimating
                    ? `Simulating Match ${shownCount}/${totalMatches}...`
                    : tr.results.wonFinal
                      ? tr.results.wins === 14
                        ? 'Undefeated 14-0 IPL Champions'
                        : 'IPL Champions'
                      : tr.results.qualified
                        ? 'Playoffs — Eliminated'
                        : 'Missed Playoffs'}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono" style={{ fontSize: '0.88rem' }}>
                    {simAnimating
                      ? `${liveWins}W–${liveLosses}L (${liveWins * 2} pts)`
                      : `#${tr.results.tableRank} · ${tr.results.wins}W–${tr.results.losses}L (${tr.results.points} pts · NRR ${tr.results.nrr >= 0 ? '+' : ''}${tr.results.nrr})`}
                  </span>
                  {simAnimating ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                      onClick={onSkipSim}
                    >
                      Skip
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      onClick={onShare}
                    >
                      <ShareIcon size={14} /> Share Dynasty
                    </button>
                  )}
                </div>
              </div>

              <div className="match-log">
                {visibleLog.map((match) => (
                  <div
                    key={match.match}
                    className={`match-pip ${match.won ? 'win' : 'loss'}`}
                    title={`${match.myScore} vs ${match.oppScore} (${match.margin})`}
                  >
                    M{match.match}
                    <br />
                    {match.opponent}
                  </div>
                ))}
              </div>

              {!simAnimating && tr.results.playoffs && (
                <>
                  <div
                    style={{
                      marginTop: 16,
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit,minmax(175px,1fr))',
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 'var(--radius)',
                        background: 'var(--base)',
                        border: `1px solid ${tr.results.playoffs.q1.won ? 'var(--exact-edge)' : 'var(--line)'}`,
                      }}
                    >
                      <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                        Qualifier 1 vs {tr.results.playoffs.q1.opponent}
                      </div>
                      <div style={{ fontWeight: 700, marginTop: 4 }}>
                        {tr.results.playoffs.q1.myScore} vs {tr.results.playoffs.q1.oppScore}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: tr.results.playoffs.q1.won ? 'var(--exact-edge)' : '#FCA5A5' }}>
                        {tr.results.playoffs.q1.margin}
                      </div>
                    </div>

                    {tr.results.playoffs.q2 && (
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 'var(--radius)',
                          background: 'var(--base)',
                          border: `1px solid ${tr.results.playoffs.q2.won ? 'var(--exact-edge)' : 'var(--line)'}`,
                        }}
                      >
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                          Qualifier 2 vs {tr.results.playoffs.q2.opponent}
                        </div>
                        <div style={{ fontWeight: 700, marginTop: 4 }}>
                          {tr.results.playoffs.q2.myScore} vs {tr.results.playoffs.q2.oppScore}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: tr.results.playoffs.q2.won ? 'var(--exact-edge)' : '#FCA5A5' }}>
                          {tr.results.playoffs.q2.margin}
                        </div>
                      </div>
                    )}

                    {tr.results.playoffs.final && (
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 'var(--radius)',
                          background: 'var(--base)',
                          border: `1px solid ${tr.results.playoffs.final.won ? 'var(--accent)' : 'var(--danger)'}`,
                        }}
                      >
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent)' }}>
                          IPL Final vs {tr.results.playoffs.final.opponent}
                        </div>
                        <div style={{ fontWeight: 700, marginTop: 4 }}>
                          {tr.results.playoffs.final.myScore} vs {tr.results.playoffs.final.oppScore}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: tr.results.playoffs.final.won ? 'var(--accent)' : '#FCA5A5' }}>
                          {tr.results.playoffs.final.margin}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mono" style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--accent)' }}>
                    Season MVP: {tr.results.playoffs.mvp}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
