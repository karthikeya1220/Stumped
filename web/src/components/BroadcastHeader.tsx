'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { sfx } from '@/lib/audio';
import {
  BoltIcon,
  ChartIcon,
  FlameIcon,
  GridIcon,
  HubIcon,
  PathIcon,
  SoundOffIcon,
  SoundOnIcon,
  StumpsIcon,
  TitleRunIcon,
  TriviaIcon,
  TrophyIcon,
  UserIcon,
  WordleIcon,
} from '@/lib/icons';

const PRIMARY_NAV = [
  { href: '/', label: 'Hub', Icon: HubIcon },
  { href: '/challenges', label: 'Quests', Icon: BoltIcon, isQuests: true },
  { href: '/leaderboard', label: 'Standings', Icon: TrophyIcon },
  { href: '/archive', label: 'Stats & Archive', Icon: ChartIcon },
];

const MODE_NAV = [
  { href: '/wordle', label: 'Wordle', Icon: WordleIcon },
  { href: '/grid', label: '3×3 Grid', Icon: GridIcon },
  { href: '/path', label: 'Path', Icon: PathIcon },
  { href: '/trivia', label: 'Trivia', Icon: TriviaIcon },
  { href: '/titlerun', label: 'Title Run', Icon: TitleRunIcon },
  { href: '/auction', label: 'Auction', Icon: TrophyIcon },
  { href: '/blitz', label: '10s Blitz', Icon: BoltIcon },
];

export function BroadcastHeader() {
  const pathname = usePathname();
  const { hub, countdownText, toast, setAccountModalOpen } = useApp();
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    setSoundEnabled(sfx.syncPreference());
  }, []);

  const user = hub?.user;
  const summary = hub?.summary;
  const modes: Array<'wordle' | 'grid' | 'path' | 'trivia'> = ['wordle', 'grid', 'path', 'trivia'];
  const doneCount = summary ? modes.filter((m) => summary[m]?.finished).length : 0;
  const claimable = (hub?.quests || []).filter((q) => q.ready && !q.claimed).length;

  const xpPct = user ? Math.min(100, Math.round((user.xpIntoLevel / Math.max(1, user.xpForLevel)) * 100)) : 0;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname === `${href}/`;
  };

  return (
    <header className="broadcast-header">
      <div className="header-inner">
        <div className="header-top">
          <Link href="/" className="brand-btn" aria-label="Stumped Home" onClick={() => sfx.click()}>
            <div className="brand-crest">
              <StumpsIcon size={24} />
            </div>
            <div>
              <div className="brand-title">
                DUGOUT<span>DLE</span>
              </div>
              <div className="brand-sub">Daily IPL Cricket Arena · 2008–2026</div>
            </div>
          </Link>

          <div className="telemetry-strip" aria-label="Daily status">
            <div className="telemetry-block">
              <div>
                <div className="telemetry-label">IST Reset</div>
                <div className="telemetry-value">{countdownText}</div>
              </div>
            </div>
            <div className="telemetry-divider" />
            <div className="telemetry-block">
              <div>
                <div className="telemetry-label">Daily Sweep</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                  <div className="sweep-pips">
                    {modes.map((m) => (
                      <span
                        key={m}
                        className={`sweep-pip ${summary?.[m]?.finished ? 'done' : ''}`}
                        title={m}
                      />
                    ))}
                  </div>
                  <span className="telemetry-value" style={{ color: 'var(--accent)' }}>
                    {doneCount}/4
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="hud-cluster">
            <div className="hud-pill hud-xp">
              <div className="hud-xp-row">
                <span style={{ color: 'var(--sky)' }}>
                  {user ? `Lv.${user.level} · ${user.title}` : 'Lv.1'}
                </span>
                <span className="mono" style={{ color: 'var(--ink-3)' }}>
                  {user ? `${user.xpIntoLevel}/${user.xpForLevel}` : '0/250'}
                </span>
              </div>
              <div className="xp-track">
                <div className="xp-fill" style={{ width: `${xpPct}%` }} />
              </div>
            </div>

            <div className="hud-pill" title="Daily Streak">
              <span style={{ color: 'var(--accent)', display: 'grid', placeItems: 'center' }}>
                <FlameIcon size={16} />
              </span>
              <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                {user ? `${user.streak}d` : '0d'}
              </span>
            </div>

            <div className="hud-pill">
              <span className="mono" style={{ fontWeight: 700, color: 'var(--sky)' }}>
                {user ? user.dp.toLocaleString() : '0'}
              </span>
              <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem', fontWeight: 700 }}>DP</span>
              <span style={{ color: 'var(--line-strong)' }}>|</span>
              <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                {user ? user.coins.toLocaleString() : '0'}
              </span>
              <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem', fontWeight: 700 }}>CR</span>
            </div>

            <button
              className="btn btn-ghost"
              type="button"
              style={{ padding: '7px 12px', fontSize: '0.82rem' }}
              onClick={() => setAccountModalOpen(true)}
            >
              <UserIcon size={15} />
              <span>{user ? `${user.handle}${user.isGuest ? ' (Guest)' : ''}` : 'Guest'}</span>
            </button>

            <button
              className="btn btn-ghost btn-icon"
              type="button"
              aria-label="Toggle sound"
              onClick={() => {
                const on = sfx.toggle();
                setSoundEnabled(on);
                toast(on ? 'Broadcast audio on' : 'Broadcast audio muted');
              }}
            >
              {soundEnabled ? <SoundOnIcon size={18} /> : <SoundOffIcon size={18} />}
            </button>
          </div>
        </div>

        <nav className="header-nav" aria-label="Primary navigation">
          <div className="nav-group">
            {PRIMARY_NAV.map(({ href, label, Icon, isQuests }) => (
              <Link
                key={href}
                href={href}
                className={`nav-btn ${isActive(href) ? 'active' : ''}`}
                onClick={() => sfx.click()}
              >
                <Icon size={15} />
                <span>{label}</span>
                {isQuests && claimable > 0 && <span className="nav-badge">{claimable}</span>}
              </Link>
            ))}
          </div>
          <div className="nav-group">
            {MODE_NAV.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className={`nav-btn ${isActive(href) ? 'active' : ''}`}
                onClick={() => sfx.click()}
              >
                <Icon size={15} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
