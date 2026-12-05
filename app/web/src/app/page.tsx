'use client';

import Link from 'next/link';
import { useApp } from '@/components/AppProvider';
import { sfx } from '@/lib/audio';

function StatusChip({ info }: { info: any }) {
  if (!info || info.status === 'unplayed') return <span className="status-chip">Unplayed</span>;
  if (info.status === 'won') return <span className="status-chip won">Solved</span>;
  if (info.status === 'lost') return <span className="status-chip lost">Missed</span>;
  if (info.finished) return <span className="status-chip won">Complete</span>;
  return <span className="status-chip active">In Progress</span>;
}

export default function HubPage() {
  const { hub } = useApp();
  if (!hub) return <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-2)' }}>Loading STUMPED arena...</div>;

  const modes = [
    { key: 'wordle', href: '/wordle', title: 'IPL Player Wordle', desc: 'Deduce the mystery IPL cricketer in 6 guesses across nation, role, franchise, debut, titles, and caps.', reward: '150+ DP', featured: true },
    { key: 'grid', href: '/grid', title: '3×3 Immaculate Grid', desc: 'Name 9 distinct IPL players matching each franchise and milestone intersection.', reward: '220 DP' },
    { key: 'path', href: '/path', title: 'Franchise Path', desc: 'Decode a player’s chronological franchise stints from 2008 to 2026.', reward: '160 DP' },
    { key: 'trivia', href: '/trivia', title: 'Daily Dugout Trivia', desc: '10 rapid-fire questions with streak multipliers across IPL records and finals.', reward: 'Up to 525 DP' },
    { key: 'titlerun', href: '/titlerun', title: 'Title Run Dynasty', desc: 'Spin the Team-Year reel, draft an 11-player Playing XI, and chase a 14-0 IPL championship.', reward: '300 DP' },
  ];

  const nextUnfinished = ['wordle', 'grid', 'path', 'trivia'].find((m) => !hub.summary[m]?.finished) || 'titlerun';

  return (
    <>
      <section className="hub-hero">
        <div>
          <h1 className="hub-headline">Daily IPL Matchday #{hub.dayNumber}</h1>
          <p className="hub-lead">
            Four deterministic daily puzzles synced to IST midnight, plus an infinite 11-player Title Run franchise simulator.
            Complete all four dailies to bank the +500 DP Daily Sweep bonus.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link href={`/${nextUnfinished}`} className="btn btn-primary" onClick={() => sfx.click()}>
              Play Next Daily
            </Link>
            <Link href="/quests" className="btn" onClick={() => sfx.click()}>
              Daily Quests
            </Link>
            <Link href="/standings" className="btn btn-ghost" onClick={() => sfx.click()}>
              Standings
            </Link>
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

      <section className="modes-grid">
        {modes.map((m) => (
          <Link key={m.key} href={m.href} className={`mode-card ${m.featured ? 'featured' : ''}`} onClick={() => sfx.click()}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <h2 className="mode-title">{m.title}</h2>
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
      </section>

      <section className="panel" style={{ padding: 20 }}>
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
      </section>
    </>
  );
}
