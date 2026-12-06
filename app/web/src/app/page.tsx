'use client';

import Link from 'next/link';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { sfx } from '@/lib/audio';

function StatusChip({ info }: { info: any }) {
  if (!info || info.status === 'unplayed') return <span className="status-chip">Unplayed</span>;
  if (info.status === 'won') return <span className="status-chip won">Solved</span>;
  if (info.status === 'lost') return <span className="status-chip lost">Missed</span>;
  if (info.finished) return <span className="status-chip won">Complete</span>;
  return <span className="status-chip active">In Progress</span>;
}

export default function HubPage() {
  const { hub, countdown, handleEnvelope, openAccount, toast } = useApp();
  if (!hub) return <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>Loading STUMPED arena...</div>;

  const modes = [
    { key: 'wordle', href: '/wordle', title: 'IPL Player Wordle', desc: 'Deduce the mystery IPL cricketer in 6 guesses across nation, role, franchise, debut, titles, and caps.', reward: '150+ DP', featured: true },
    { key: 'grid', href: '/grid', title: '3×3 Immaculate Grid', desc: 'Name 9 distinct IPL players matching each franchise and milestone intersection.', reward: '220 DP' },
    { key: 'path', href: '/path', title: 'Franchise Path', desc: 'Decode a player’s chronological franchise stints from 2008 to 2026.', reward: '160 DP' },
    { key: 'trivia', href: '/trivia', title: 'Daily Dugout Trivia', desc: '10 rapid-fire questions with streak multipliers across IPL records and finals.', reward: 'Up to 525 DP' },
    { key: 'titlerun', href: '/titlerun', title: 'Title Run Dynasty', desc: 'Spin the Team-Year reel, draft an 11-player Playing XI, and chase a 14-0 IPL championship.', reward: '300 DP' },
  ];

  const moreWays = [
    { href: '/wordle?mode=infinite', title: 'Wordle Infinite', tag: 'Unlimited', desc: 'A fresh mystery IPL cricketer every round.' },
    { href: '/grid?mode=infinite', title: 'Grid Infinite', tag: 'Unlimited', desc: 'Generate a new 3×3 franchise & milestone board anytime.' },
    { href: '/path?mode=infinite', title: 'Path Infinite', tag: 'Unlimited', desc: 'Endless career timelines from 2008 to 2026.' },
    { href: '/path?mode=rush', title: 'Path Rush', tag: '60s Blitz', desc: '60 seconds on the clock — how many careers can you decode?' },
  ];

  const howToPlay = [
    { href: '/wordle', title: 'Wordle', text: 'Guess the hidden IPL player in 6 tries using nation, role, franchise, debut, titles, and caps clues.' },
    { href: '/grid', title: '3×3 Grid', text: 'Match each row & column intersection with 9 unique players. You get 3 lives.' },
    { href: '/path', title: 'Franchise Path', text: 'Identify the cricketer from their chronological IPL teams, revealed one stint at a time.' },
    { href: '/trivia', title: 'Dugout Trivia', text: 'Answer 10 daily IPL questions with streak multipliers. Use A–D or 1–4 keys.' },
    { href: '/titlerun', title: 'Title Run', text: 'Spin Team-Year reels, draft an 11-player XI with role & chemistry bonuses, and simulate the season.' },
  ];

  const nextUnfinished = ['wordle', 'grid', 'path', 'trivia'].find((m) => !hub.summary[m]?.finished) || 'titlerun';
  const xpPct = Math.min(100, Math.round((hub.user.xpIntoLevel / Math.max(1, hub.user.xpForLevel)) * 100));

  async function claimQuestInline(id: string) {
    try {
      const res = await api.claimQuest(id);
      handleEnvelope(res);
      sfx.success();
    } catch (err: any) {
      sfx.error();
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <section className="hub-hero">
        <div>
          <h1 className="hub-headline">Daily IPL Matchday #{hub.dayNumber}</h1>
          <p className="hub-lead">
            Four deterministic daily puzzles synced to IST midnight, plus an infinite 11-player Title Run franchise simulator.
            Complete all four dailies to bank the +500 DP Daily Sweep bonus.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <Link href={`/${nextUnfinished}`} className="btn btn-primary" onClick={() => sfx.click()}>
              Play Next Daily
            </Link>
            <Link href="/quests" className="btn" onClick={() => sfx.click()}>
              Daily Quests
            </Link>
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink-3)' }}>
              Reset in {countdown}
            </span>
          </div>
        </div>

        <div className="scoreboard-box">
          <div className="scoreboard-row">
            <span className="scoreboard-key">IST Calendar Day</span>
            <span className="scoreboard-val">{hub.day}</span>
          </div>
          <div className="scoreboard-row">
            <span className="scoreboard-key">Daily Sweep</span>
            <span className="scoreboard-val" style={{ color: 'var(--accent)' }}>
              {hub.completedCount} / 4
            </span>
          </div>
          <div className="scoreboard-row">
            <span className="scoreboard-key">Verified Roster</span>
            <span className="scoreboard-val">{hub.rosterSize} Cricketers</span>
          </div>
          <div className="scoreboard-row">
            <span className="scoreboard-key">Best Streak</span>
            <span className="scoreboard-val">{hub.user.bestStreak} days</span>
          </div>
        </div>
      </section>

      <section className="kpi-strip" aria-label="Player status">
        <div className="kpi-card">
          <div className="kpi-label">Level &amp; Rank</div>
          <div className="kpi-value" style={{ color: 'var(--sky)' }}>
            Lv.{hub.user.level} · {hub.user.title}
          </div>
          <div className="xp-track" style={{ marginTop: 4 }}>
            <div className="xp-fill" style={{ width: `${xpPct}%` }} />
          </div>
          <div className="kpi-sub mono" style={{ fontSize: '0.76rem' }}>
            {hub.user.xpIntoLevel}/{hub.user.xpForLevel} XP · {hub.user.dp.toLocaleString()} DP
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Daily Streak</div>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>
            {hub.user.streak} {hub.user.streak === 1 ? 'day' : 'days'}
          </div>
          <div className="kpi-sub">
            Best: <strong>{hub.user.bestStreak} days</strong>
            {hub.user.isGuest && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={openAccount}
                  style={{ background: 'none', border: 'none', padding: 0, color: 'var(--sky)', cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}
                >
                  Save account
                </button>
              </>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Daily Sweep</div>
          <div className="kpi-value">
            {hub.completedCount} / 4
          </div>
          <div className="kpi-sub">
            {hub.sweepClaimed ? (
              <span style={{ color: 'var(--exact-edge)', fontWeight: 600 }}>+500 DP Sweep banked today</span>
            ) : (
              'Finish all 4 dailies for +500 DP & +150 CR'
            )}
          </div>
        </div>
      </section>

      {hub.quests?.length > 0 && (
        <section className="hub-section" aria-label="Today's Challenges">
          <div className="hub-section-head">
            <h2 className="hub-section-title">Today&apos;s Challenges</h2>
            <Link href="/quests" className="mono" style={{ fontSize: '0.78rem', color: 'var(--sky)', textDecoration: 'none' }}>
              All quests →
            </Link>
          </div>
          <div className="quest-mini-grid">
            {hub.quests.map((q: any) => {
              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              return (
                <div key={q.id} className={`quest-mini-card ${q.ready && !q.claimed ? 'ready' : ''}`}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: '0.95rem' }}>{q.title}</strong>
                      <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent)' }}>
                        +{q.dp} DP · +{q.coins} CR
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: 4 }}>{q.desc}</div>
                  </div>
                  <div>
                    <div className="quest-bar-track">
                      <div className="quest-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                      <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                        {q.progress}/{q.target}
                      </span>
                      {q.claimed ? (
                        <span className="status-chip won">Claimed</span>
                      ) : q.ready ? (
                        <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={() => claimQuestInline(q.id)}>
                          Claim
                        </button>
                      ) : (
                        <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>In progress</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="hub-section" aria-label="Daily puzzles">
        <div className="hub-section-head">
          <h2 className="hub-section-title">Daily Puzzles</h2>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
            Synced to IST midnight · Same puzzle for everyone
          </span>
        </div>
        <div className="modes-grid" style={{ marginBottom: 0 }}>
          {modes.map((m) => (
            <Link key={m.key} href={m.href} className={`mode-card ${m.featured ? 'featured' : ''}`} onClick={() => sfx.click()}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <h3 className="mode-title">{m.title}</h3>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>
                      {m.reward}
                    </div>
                  </div>
                  {m.key === 'titlerun' ? <span className="status-chip active">11-Player XI</span> : <StatusChip info={hub.summary[m.key]} />}
                </div>
                <p className="mode-desc">{m.desc}</p>
              </div>
              {m.featured && <span className="btn btn-primary">Enter Pitch</span>}
            </Link>
          ))}
        </div>
      </section>

      <section className="hub-section" aria-label="More ways to play">
        <div className="hub-section-head">
          <h2 className="hub-section-title">More Ways to Play</h2>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
            Unlimited &amp; timed modes
          </span>
        </div>
        <div className="more-play-grid">
          {moreWays.map((item) => (
            <Link key={item.href} href={item.href} className="more-play-card" onClick={() => sfx.click()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong className="display" style={{ fontSize: '1.25rem' }}>{item.title}</strong>
                <span className="status-chip active">{item.tag}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)' }}>{item.desc}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="hub-two-col">
        <div className="panel" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h2 className="display" style={{ margin: 0, fontSize: '1.45rem' }}>
              Top Standings
            </h2>
            <Link href="/standings" className="mono" style={{ fontSize: '0.78rem', color: 'var(--sky)', textDecoration: 'none' }}>
              Full leaderboard →
            </Link>
          </div>
          {hub.topStandings?.length ? (
            <table className="standings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Rank</th>
                  <th>DP</th>
                </tr>
              </thead>
              <tbody>
                {hub.topStandings.map((row: any) => (
                  <tr key={`${row.rank}-${row.handle}`} className={row.isYou ? 'is-you' : ''}>
                    <td className="mono">{row.rank}</td>
                    <td>
                      <strong>{row.handle}</strong>
                      {row.isYou && <span className="status-chip active" style={{ marginLeft: 6 }}>You</span>}
                    </td>
                    <td style={{ color: 'var(--ink-2)', fontSize: '0.82rem' }}>Lv.{row.level}</td>
                    <td className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{row.dp.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ color: 'var(--ink-3)', margin: 0 }}>Play any mode to post your score on the standings.</p>
          )}
        </div>

        <div className="panel" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h2 className="display" style={{ margin: 0, fontSize: '1.45rem' }}>
              7-Day Form Guide
            </h2>
            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
              Modes finished per IST day
            </span>
          </div>
          <div className="history-strip">
            {hub.history.map((d: any) => (
              <div key={d.day} className={`history-day ${d.completed >= 4 ? 'full' : ''}`}>
                <div className="history-day-count">{d.completed}/4</div>
                <div className="history-day-label">{d.day.slice(5)}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hub-section" aria-label="How to play">
        <div className="hub-section-head">
          <h2 className="hub-section-title">How to Play</h2>
        </div>
        <div className="howto-grid">
          {howToPlay.map((item) => (
            <div key={item.href} className="howto-card">
              <div>
                <h3 className="display" style={{ margin: '0 0 6px', fontSize: '1.2rem' }}>{item.title}</h3>
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-2)' }}>{item.text}</p>
              </div>
              <Link href={item.href} className="mono" style={{ fontSize: '0.75rem', color: 'var(--sky)', textDecoration: 'none' }}>
                Play {item.title} →
              </Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
