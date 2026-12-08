'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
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

function useScrollReveal() {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

export default function HubPage() {
  const { hub, hubError, refreshHub } = useApp();
  const router = useRouter();
  const modesReveal = useScrollReveal();
  const historyReveal = useScrollReveal();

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
          <h1 className="hub-headline">
            Daily IPL Matchday #{hub.dayNumber}
            <svg className="hub-crayon-underline" viewBox="0 0 220 14" fill="none" aria-hidden="true">
              <path
                d="M3 9.5C58 4.2 146 3.5 217 8.5"
                stroke="#D83828"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
          </h1>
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

        <div className="hub-hero-visual">
          <div className="hub-poster-art" aria-hidden="true">
            <svg width="240" height="164" viewBox="0 0 240 164" fill="none">
              <path d="M40 144C95 136 155 138 205 144" stroke="#1450B8" strokeWidth="6" strokeLinecap="round" />
              <path d="M58 152C102 147 148 148 188 152" stroke="#1450B8" strokeWidth="4" strokeLinecap="round" />
              <rect x="86" y="34" width="12" height="106" rx="2" fill="#48963B" transform="rotate(-2 86 34)" />
              <rect x="114" y="30" width="12" height="110" rx="2" fill="#48963B" />
              <rect x="142" y="34" width="12" height="106" rx="2" fill="#48963B" transform="rotate(2 142 34)" />
              <rect x="84" y="25" width="34" height="7" rx="2" fill="#1450B8" />
              <rect x="122" y="25" width="34" height="7" rx="2" fill="#1450B8" />
              <circle cx="182" cy="72" r="20" fill="#D83828" />
              <path d="M170 60C177 68 186 76 194 84" stroke="#F2EDE2" strokeWidth="2.4" strokeDasharray="3 3" />
              <path d="M54 52L70 62" stroke="#D83828" strokeWidth="4" strokeLinecap="round" />
              <path d="M50 74L68 77" stroke="#D83828" strokeWidth="4" strokeLinecap="round" />
              <path d="M188 32L202 22" stroke="#D83828" strokeWidth="4" strokeLinecap="round" />
            </svg>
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
        </div>
      </section>

      <section
        ref={modesReveal.ref}
        className={`modes-grid reveal-section ${modesReveal.visible ? 'is-visible' : ''}`}
      >
        {modes.map(({ key, href, title, desc, Icon, reward, featured }, idx) => {
          const info =
            key === 'titlerun' || key === 'auction' || key === 'blitz'
              ? null
              : hub.summary[key];
          const tabTone = idx % 3 === 0 ? '' : idx % 3 === 1 ? 'poppy' : 'leaf';
          const tabLabel =
            key === 'wordle'
              ? 'WORDLE'
              : key === 'grid'
                ? '3×3 GRID'
                : key === 'path'
                  ? 'STINTS'
                  : key === 'trivia'
                    ? 'QUIZ'
                    : key === 'titlerun'
                      ? 'DYNASTY'
                      : key === 'auction'
                        ? 'AUCTION'
                        : 'BLITZ';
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
                <span className={`mode-cut-tab ${tabTone}`}>{tabLabel}</span>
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

      <section
        ref={historyReveal.ref}
        className={`panel reveal-section ${historyReveal.visible ? 'is-visible' : ''}`}
        style={{ padding: 20 }}
      >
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
