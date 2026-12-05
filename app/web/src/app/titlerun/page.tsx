'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { launchConfetti, sfx } from '@/lib/audio';
import { useApp } from '@/components/AppProvider';
import { TeamPill } from '@/lib/icons';

export default function TitleRunPage() {
  const { handleEnvelope, toast } = useApp();
  const [state, setState] = useState<any>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [spinLabel, setSpinLabel] = useState('SPINNING...');
  const [simShown, setSimShown] = useState<number | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);

  useEffect(() => {
    api.titlerun().then((res) => {
      setState(res.state);
      setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      handleEnvelope(res);
    });
  }, [handleEnvelope]);

  if (!state) return <div className="panel" style={{ padding: 32, textAlign: 'center' }}>Loading Title Run Dynasty...</div>;

  const allFilled = state.slots.every((s: any) => s.card !== null);
  const filledCount = state.slots.filter((s: any) => s.card !== null).length;
  const m = state.metrics || { baseOvr: 0, fitBonus: 0, chemistryBonus: 0, totalOvr: 0, chemistryPairs: [] };
  const candidates = state.current?.candidates || [];
  const activeCandidate = candidates.find((c: any) => c.playerId === selectedCandidate) || candidates[0] || null;

  const totalMatches = state.results?.log?.length || 0;
  const shownCount = simShown === null ? totalMatches : Math.min(totalMatches, simShown);
  const simAnimating = Boolean(state.results && simShown !== null && simShown < totalMatches);
  const visibleLog = state.results ? state.results.log.slice(0, shownCount) : [];
  const liveWins = visibleLog.filter((x: any) => x.won).length;
  const liveLosses = visibleLog.length - liveWins;

  async function onSpin() {
    try {
      setSpinning(true);
      const reelTeams = ['CSK 2011', 'MI 2020', 'RCB 2016', 'KKR 2024', 'SRH 2016', 'RR 2008', 'GT 2022'];
      let step = 0;
      const ticker = setInterval(() => {
        setSpinLabel(reelTeams[step % reelTeams.length]);
        sfx.click();
        step += 1;
      }, 75);
      const res = await api.titlerunSpin();
      setTimeout(() => {
        clearInterval(ticker);
        setSpinning(false);
        setState(res.state);
        setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      }, 420);
    } catch (err: any) {
      setSpinning(false);
      toast(err.message, 'error');
    }
  }

  async function onAssign(slotIdx: number) {
    if (spinning) return;
    try {
      const res = await api.titlerunAssign(slotIdx, activeCandidate?.playerId ?? null);
      setState(res.state);
      setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
      sfx.success();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  }

  async function onSimulate() {
    try {
      const res = await api.titlerunSimulate();
      setState(res.state);
      setSimShown(1);
      const total = res.state.results?.log?.length || 14;
      let current = 1;
      const timer = setInterval(() => {
        current += 1;
        if (current >= total) {
          clearInterval(timer);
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
    } catch (err: any) {
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Title Run Dynasty</h1>
          <p className="page-subtitle">
            Spin the reel to land on an IPL franchise & season, pick a player from that squad, and build a 14-0 Playing XI.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={async () => {
            const res = await api.titlerunReset();
            setState(res.state);
            setSimShown(null);
            setSelectedCandidate(res.state.current?.candidates?.[0]?.playerId ?? null);
            sfx.click();
          }}
        >
          New XI Draft
        </button>
      </div>

      <div className="titlerun-layout">
        <div className="panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, alignSelf: 'start' }}>
          <div className="era-reel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
                Franchise & Season Reel
              </span>
              {state.current && !spinning && (
                <span className={`status-chip ${state.current.champion ? 'won' : ''}`}>
                  {state.current.champion ? 'Champion Season' : 'Contender'}
                </span>
              )}
            </div>

            {spinning ? (
              <div className="display" style={{ fontSize: '2.4rem', color: 'var(--accent)', padding: '18px 0' }}>
                {spinLabel}
              </div>
            ) : state.current ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <TeamPill code={state.current.team} />
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--sky)', fontSize: '1rem' }}>
                    {state.current.year}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 10 }}>
                  Pick 1 player from {state.current.label}:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
                  {candidates.map((c: any) => {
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
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                          {c.name}{' '}
                          {c.isOrangeCap && <span className="status-chip active" style={{ marginLeft: 4 }}>Orange Cap</span>}
                          {c.isPurpleCap && <span className="status-chip won" style={{ marginLeft: 4 }}>Purple Cap</span>}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>
                          {c.role} · {c.country}
                        </div>
                      </div>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)', fontSize: '0.86rem' }}>
                          OVR {c.rating}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div style={{ color: 'var(--ink-3)', padding: '16px 0' }}>Playing XI Complete (11/11)</div>
            )}
          </div>

          <button type="button" className="btn" disabled={state.rerolls <= 0 || state.results || allFilled || spinning} onClick={onSpin}>
            Spin Reel ({state.rerolls} re-rolls left)
          </button>

          {!state.results && !allFilled && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                try {
                  const res = await api.titlerunBoost();
                  setState(res.state);
                  handleEnvelope(res);
                  sfx.success();
                } catch (err: any) {
                  sfx.error();
                  toast(err.message, 'error');
                }
              }}
            >
              Buy +3 Re-rolls (25 CR)
            </button>
          )}

          <div style={{ padding: 12, borderRadius: 'var(--radius)', background: 'var(--base)', border: '1px solid var(--line)', display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)' }}>Base</div>
              <div className="mono" style={{ fontWeight: 700 }}>{m.baseOvr || '--'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)' }}>Role Fit</div>
              <div className="mono" style={{ fontWeight: 700, color: 'var(--exact-edge)' }}>+{m.fitBonus}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)' }}>Chem</div>
              <div className="mono" style={{ fontWeight: 700, color: 'var(--sky)' }}>+{m.chemistryBonus}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)' }}>XI OVR</div>
              <div className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>{m.totalOvr || '--'}</div>
            </div>
          </div>

          <button type="button" className="btn btn-primary" disabled={!allFilled || Boolean(state.results)} onClick={onSimulate}>
            Simulate 14-Match Season ({filledCount}/11)
          </button>
        </div>

        <div className="panel" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <h2 className="display" style={{ margin: 0, fontSize: '1.55rem' }}>
              Playing XI ({filledCount}/11)
            </h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {m.chemistryPairs.length ? (
                m.chemistryPairs.map((p: any) => (
                  <span key={p.team} className="status-chip won">
                    {p.team} ×{p.count} (+{p.count - 1} OVR)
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
            {state.slots.map((slot: any, idx: number) => {
              const isCap = state.captainSlot === idx;
              const currentFits = activeCandidate && !slot.card && slot.roles.includes(activeCandidate.role);
              const cardFits = slot.card && slot.roles.includes(slot.card.role);

              return (
                <div
                  key={slot.key}
                  className={`era-slot ${slot.card ? 'filled' : ''}`}
                  style={{
                    cursor: slot.card || state.results ? 'default' : 'pointer',
                    borderColor: currentFits ? 'var(--sky)' : undefined,
                  }}
                  onClick={() => !slot.card && !state.results && onAssign(idx)}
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
                        <span className="mono" style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.86rem' }}>
                          {slot.card.rating}
                        </span>
                        {!state.results && !isCap && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: '3px 7px', fontSize: '0.72rem' }}
                            onClick={async (e) => {
                              e.stopPropagation();
                              const res = await api.titlerunCaptain(idx);
                              setState(res.state);
                              sfx.click();
                            }}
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

          {state.results && (
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <h3
                  className="display"
                  style={{
                    margin: 0,
                    fontSize: '1.75rem',
                    color: simAnimating
                      ? 'var(--sky)'
                      : state.results.wonFinal
                        ? 'var(--accent)'
                        : state.results.qualified
                          ? 'var(--sky)'
                          : '#FCA5A5',
                  }}
                >
                  {simAnimating
                    ? `Simulating Match ${shownCount}/${totalMatches}...`
                    : state.results.wonFinal
                      ? state.results.wins === 14
                        ? 'Undefeated 14-0 IPL Champions'
                        : 'IPL Champions'
                      : state.results.qualified
                        ? 'Playoffs — Eliminated'
                        : 'Missed Playoffs'}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono" style={{ fontSize: '0.88rem' }}>
                    {simAnimating
                      ? `${liveWins}W–${liveLosses}L (${liveWins * 2} pts)`
                      : `#${state.results.tableRank} · ${state.results.wins}W–${state.results.losses}L (${state.results.points} pts · NRR ${state.results.nrr >= 0 ? '+' : ''}${state.results.nrr})`}
                  </span>
                  {simAnimating ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                      onClick={() => {
                        setSimShown(null);
                        if (state.results?.wonFinal) {
                          sfx.roar();
                          launchConfetti();
                        }
                      }}
                    >
                      Skip
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      onClick={() => {
                        const outcome = state.results.wonFinal ? 'IPL Champions' : state.results.qualified ? 'Playoffs' : 'League Stage';
                        const capName = state.slots[state.captainSlot]?.card?.name || '';
                        const line =
                          `STUMPED Title Run Dynasty · ${state.results.wins}W-${state.results.losses}L (${outcome})\nXI OVR: ${m.totalOvr} | Cap: ${capName}\n` +
                          state.results.log.map((x: any) => (x.won ? '🟩' : '🟥')).join('');
                        navigator.clipboard?.writeText(line);
                        toast('Dynasty scorecard copied to clipboard', 'success');
                      }}
                    >
                      Share Dynasty
                    </button>
                  )}
                </div>
              </div>

              <div className="match-log">
                {visibleLog.map((match: any) => (
                  <button
                    key={match.match}
                    type="button"
                    className={`match-pip ${match.won ? 'win' : 'loss'}`}
                    style={{
                      cursor: 'pointer',
                      outline: selectedMatch === match.match ? '2px solid var(--accent)' : undefined,
                    }}
                    title={`${match.myScore} vs ${match.oppScore} (${match.margin})`}
                    onClick={() => setSelectedMatch(selectedMatch === match.match ? null : match.match)}
                  >
                    M{match.match}
                    <br />
                    {match.opponent}
                  </button>
                ))}
              </div>

              {(() => {
                const activeMatch =
                  visibleLog.find((x: any) => x.match === selectedMatch) ||
                  (!simAnimating ? visibleLog[visibleLog.length - 1] : null);
                if (!activeMatch || !activeMatch.phases) return null;
                return (
                  <div style={{ marginTop: 14, padding: 14, borderRadius: 'var(--radius)', background: 'var(--base)', border: '1px solid var(--line)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <strong style={{ fontSize: '0.92rem' }}>
                        Match {activeMatch.match} vs {activeMatch.opponent} · {activeMatch.myScore} vs {activeMatch.oppScore} ({activeMatch.margin})
                      </strong>
                      <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>
                        {activeMatch.venue} · {activeMatch.pitch}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8, fontSize: '0.82rem' }}>
                      <div>
                        <span style={{ color: 'var(--ink-3)' }}>Powerplay (1–6):</span>{' '}
                        <strong className="mono">{activeMatch.phases.pp}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--ink-3)' }}>Middle (7–15):</span>{' '}
                        <strong className="mono">{activeMatch.phases.mid}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--ink-3)' }}>Death (16–20):</span>{' '}
                        <strong className="mono">{activeMatch.phases.death}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--ink-3)' }}>POTM:</span>{' '}
                        <strong style={{ color: 'var(--accent)' }}>{activeMatch.potm}</strong>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {!simAnimating && (state.results.orangeCap || state.results.purpleCap) && (
                <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {state.results.orangeCap && (
                    <span className="status-chip active">
                      XI Orange Cap: {state.results.orangeCap.name} ({state.results.orangeCap.runs} runs)
                    </span>
                  )}
                  {state.results.purpleCap && (
                    <span className="status-chip won">
                      XI Purple Cap: {state.results.purpleCap.name} ({state.results.purpleCap.wickets} wkts)
                    </span>
                  )}
                </div>
              )}

              {!simAnimating && state.results.playoffs && (
                <>
                  <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(175px,1fr))', gap: 10 }}>
                    <div style={{ padding: 12, borderRadius: 'var(--radius)', background: 'var(--base)', border: `1px solid ${state.results.playoffs.q1.won ? 'var(--exact-edge)' : 'var(--line)'}` }}>
                      <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                        Qualifier 1 vs {state.results.playoffs.q1.opponent}
                      </div>
                      <div style={{ fontWeight: 700, marginTop: 4 }}>
                        {state.results.playoffs.q1.myScore} vs {state.results.playoffs.q1.oppScore}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: state.results.playoffs.q1.won ? 'var(--exact-edge)' : '#FCA5A5' }}>
                        {state.results.playoffs.q1.margin}
                      </div>
                    </div>
                    {state.results.playoffs.q2 && (
                      <div style={{ padding: 12, borderRadius: 'var(--radius)', background: 'var(--base)', border: `1px solid ${state.results.playoffs.q2.won ? 'var(--exact-edge)' : 'var(--line)'}` }}>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                          Qualifier 2 vs {state.results.playoffs.q2.opponent}
                        </div>
                        <div style={{ fontWeight: 700, marginTop: 4 }}>
                          {state.results.playoffs.q2.myScore} vs {state.results.playoffs.q2.oppScore}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: state.results.playoffs.q2.won ? 'var(--exact-edge)' : '#FCA5A5' }}>
                          {state.results.playoffs.q2.margin}
                        </div>
                      </div>
                    )}
                    {state.results.playoffs.final && (
                      <div style={{ padding: 12, borderRadius: 'var(--radius)', background: 'var(--base)', border: `1px solid ${state.results.playoffs.final.won ? 'var(--accent)' : 'var(--danger)'}` }}>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent)' }}>
                          IPL Final vs {state.results.playoffs.final.opponent}
                        </div>
                        <div style={{ fontWeight: 700, marginTop: 4 }}>
                          {state.results.playoffs.final.myScore} vs {state.results.playoffs.final.oppScore}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: state.results.playoffs.final.won ? 'var(--accent)' : '#FCA5A5' }}>
                          {state.results.playoffs.final.margin}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mono" style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--accent)' }}>
                    Season MVP: {state.results.playoffs.mvp}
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
