'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';
import { useApp } from '@/components/AppProvider';
import { sfx } from '@/lib/audio';
import { BoltIcon, CheckIcon, GridIcon, PathIcon, TitleRunIcon, TriviaIcon, TrophyIcon, WordleIcon, XIcon } from '@/lib/icons';
import type { ModeSummary } from '@/lib/types';

function StatusBadge({ info }: { info?: ModeSummary | null }) {
  if (!info || info.status === 'unplayed') return <span className="status-chip">Unplayed</span>;
  if (info.status === 'won') {
    return (
      <span className="status-chip won">
        <CheckIcon size={12} /> Solved
      </span>
    );
  }
  if (info.status === 'lost') {
    return (
      <span className="status-chip lost">
        <XIcon size={12} /> Missed
      </span>
    );
  }
  if (info.finished) {
    return (
      <span className="status-chip won">
        <CheckIcon size={12} /> Complete
      </span>
    );
  }
  return <span className="status-chip active">In Progress</span>;
}

export default function HubPage() {
  const { hub, hubError, refreshHub } = useApp();
  const router = useRouter();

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
        Loading hub...
      </div>
    );
  }

  const modes = [
    {
      key: 'wordle' as const,
      href: '/wordle',
      title: 'IPL Player Wordle',
      desc: 'Deduce the mystery IPL cricketer in 6 guesses across nation, role, franchise, debut, titles, and caps.',
      Icon: WordleIcon,
      reward: '150+ DP',
      featured: true,
    },
    {
      key: 'grid' as const,
      href: '/grid',
      title: '3×3 Immaculate Grid',
      desc: 'Name 9 distinct IPL players matching each franchise and milestone intersection.',
      Icon: GridIcon,
      reward: '220 DP',
    },
    {
      key: 'path' as const,
      href: '/path',
      title: 'Franchise Path',
      desc: 'Decode a player’s chronological franchise stints from 2008 to 2026.',
      Icon: PathIcon,
      reward: '160 DP',
    },
    {
      key: 'trivia' as const,
      href: '/trivia',
      title: 'Daily Dugout Trivia',
      desc: '10 rapid-fire questions with streak multipliers across IPL records and finals.',
      Icon: TriviaIcon,
      reward: 'Up to 525 DP',
    },
    {
      key: 'titlerun' as const,
      href: '/titlerun',
      title: 'Title Run Dynasty',
      desc: 'Spin the era reel, draft an 11-player XI with Wildcards & Impact Sub, and simulate a 14-match season.',
      Icon: TitleRunIcon,
      reward: '300 DP',
    },
    {
      key: 'auction' as const,
      href: '/auction',
      title: 'IPL Mega Auction',
      desc: 'Outbid 9 rival franchises with a ₹100 Cr purse, RTM cards, and overseas limits.',
      Icon: TrophyIcon,
      reward: '260 DP',
    },
    {
      key: 'blitz' as const,
      href: '/blitz',
      title: '10s Higher or Out',
      desc: 'Beat the 10-second clock comparing IPL Sixes, Runs, Wickets, and Matches.',
      Icon: BoltIcon,
      reward: 'Streak DP',
    },
  ];

  const nextUnfinished = (['wordle', 'grid', 'path', 'trivia'] as const).find((m) => !hub.summary[m]?.finished) || 'titlerun';

  return (
    <>
      <section className="hub-hero">
        <div>
          <h1 className="hub-headline">Daily IPL Matchday #{hub.dayNumber}</h1>
          <p className="hub-lead">
            Four deterministic daily puzzles synced to IST midnight, plus an infinite Title Run franchise simulator.
            Complete all four dailies to bank the +500 DP Daily Sweep bonus.
          </p>
          <div className="hub-actions">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                sfx.click();
                router.push(`/${nextUnfinished}`);
              }}
            >
              Play Next Daily
            </button>
            <Link href="/challenges" className="btn" onClick={() => sfx.click()}>
              Daily Quests
            </Link>
            <Link href="/leaderboard" className="btn btn-ghost" onClick={() => sfx.click()}>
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
        {modes.map(({ key, href, title, desc, Icon, reward, featured }) => {
          const info =
            key === 'titlerun' || key === 'auction' || key === 'blitz'
              ? null
              : hub.summary[key];
          return (
            <button
              key={key}
              type="button"
              className={`mode-card ${featured ? 'featured' : ''}`}
              onClick={() => {
                sfx.click();
                router.push(href);
              }}
            >
              <div>
                <div className="mode-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="mode-icon-box">
                      <Icon size={20} />
                    </div>
                    <div>
                      <h2 className="mode-title">{title}</h2>
                      <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>
                        {reward}
                      </div>
                    </div>
                  </div>
                  {key === 'titlerun' ? (
                    <span className="status-chip active">Replayable</span>
                  ) : (
                    <StatusBadge info={info} />
                  )}
                </div>
                <p className="mode-desc">{desc}</p>
              </div>
              {featured && (
                <span className="btn btn-primary" style={{ pointerEvents: 'none' }}>
                  Enter Pitch
                </span>
              )}
            </button>
          );
        })}
      </section>

      <section className="panel" style={{ padding: 20 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h2 className="display" style={{ margin: 0, fontSize: '1.45rem' }}>
            7-Day Form Guide
          </h2>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
            Modes finished per IST day
          </span>
        </div>
        <div className="history-strip">
          {hub.history.map((d) => (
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
