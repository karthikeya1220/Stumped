'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { TeamLogo } from '@/components/TeamLogo';
import { sfx } from '@/lib/audio';
import { BoltIcon, CheckIcon, GridIcon, PathIcon, TitleRunIcon, TriviaIcon, TrophyIcon, WordleIcon, XIcon } from '@/lib/icons';
import { FRANCHISE_LIST } from '@/lib/teams';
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
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [activeTeamCode, setActiveTeamCode] = useState<string>('CSK');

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
  const activeTeam = FRANCHISE_LIST.find((t) => t.code === activeTeamCode) || FRANCHISE_LIST[0];

  const onSpinWheel = () => {
    if (spinning) return;
    setSpinning(true);
    sfx.batHit(true);
    const pickIdx = Math.floor(Math.random() * FRANCHISE_LIST.length);
    const stepDeg = 360 / FRANCHISE_LIST.length;
    const nextAngle = wheelAngle + 720 + (360 - pickIdx * stepDeg);
    setWheelAngle(nextAngle);
    setActiveTeamCode(FRANCHISE_LIST[pickIdx].code);
    setTimeout(() => {
      setSpinning(false);
      router.push(`/${nextUnfinished}`);
    }, 850);
  };

  return (
    <>
      <section className="hub-hero">
        <div className="hub-hero-copy">
          <h1 className="hub-headline">
            10 Franchises.{' '}
            <span className="hub-day-stamp" aria-label={`Matchday ${hub.dayNumber}`}>
              #{hub.dayNumber}
            </span>
            <br />
            1,000+ Legends.
            <svg className="hub-crayon-underline" viewBox="0 0 260 16" fill="none" aria-hidden="true">
              <path
                d="M4 11C68 4.5 178 3.5 256 9.5"
                stroke="#D83828"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
            </svg>
          </h1>
          <p className="hub-lead">
            Spin the franchise wheel or jump straight into today&apos;s 3×3 Grid, Wordle, Path, and Trivia.
            Clear all four daily arenas to bank the +500 DP Daily Sweep.
          </p>
          <div className="hub-actions">
            <button
              className="btn btn-primary hub-cta-primary"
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
          </div>
          <div className="hub-meta-row mono">
            <span>{hub.user.streak}d Streak</span>
            <span aria-hidden="true">·</span>
            <span>{hub.completedCount}/4 Daily Sweep</span>
            <span aria-hidden="true">·</span>
            <span>{hub.rosterSize} Cricketers</span>
          </div>
        </div>

        <div className="hub-wheel-stage">
          <div className="hub-wheel-shell">
            <div
              className="hub-wheel-ring"
              style={{ transform: `rotate(${wheelAngle}deg)` }}
            >
              {FRANCHISE_LIST.map((team, idx) => {
                const angle = (idx / FRANCHISE_LIST.length) * 360 - 90;
                const rad = (angle * Math.PI) / 180;
                const radiusPct = 38;
                const left = `${50 + radiusPct * Math.cos(rad)}%`;
                const top = `${50 + radiusPct * Math.sin(rad)}%`;
                const isSelected = activeTeam.code === team.code;
                return (
                  <button
                    key={team.code}
                    type="button"
                    className={`hub-wheel-spoke ${isSelected ? 'active' : ''}`}
                    style={{
                      left,
                      top,
                      transform: `translate(-50%, -50%) rotate(${-wheelAngle}deg)`,
                    }}
                    aria-label={`${team.name} — Play 3×3 Grid`}
                    onMouseEnter={() => {
                      setActiveTeamCode(team.code);
                    }}
                    onClick={() => {
                      sfx.click();
                      setActiveTeamCode(team.code);
                      router.push('/grid');
                    }}
                  >
                    <TeamLogo code={team.code} size={26} />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={`hub-wheel-center ${spinning ? 'is-spinning' : ''}`}
              onClick={onSpinWheel}
              disabled={spinning}
            >
              <span className="hub-wheel-center-kicker mono">
                {spinning ? 'SPINNING' : 'SPIN & PLAY'}
              </span>
              <span className="hub-wheel-center-main">
                PLAY<br />TODAY →
              </span>
            </button>
          </div>

          <div className="hub-wheel-caption mono" aria-live="polite">
            <span className="hub-wheel-dot" style={{ background: activeTeam.primary }} />
            <span>{activeTeam.name}</span>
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
