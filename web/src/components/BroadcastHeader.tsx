'use client';

import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { sfx } from '@/lib/audio';
import {
  BoltIcon,
  ChartIcon,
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
  XIcon,
} from '@/lib/icons';

const PRIMARY_NAV = [
  { href: '/', label: 'Hub', Icon: HubIcon },
  { href: '/challenges', label: 'Quests', Icon: BoltIcon, isQuests: true },
  { href: '/leaderboard', label: 'Standings', Icon: TrophyIcon },
  { href: '/archive', label: 'Archive', Icon: ChartIcon },
];

const MODE_NAV = [
  { href: '/grid', label: '3×3 Grid', Icon: GridIcon },
  { href: '/wordle', label: 'Wordle', Icon: WordleIcon },
  { href: '/path', label: 'Franchise Path', Icon: PathIcon },
  { href: '/trivia', label: 'Dugout Trivia', Icon: TriviaIcon },
  { href: '/titlerun', label: 'Title Run XI', Icon: TitleRunIcon },
  { href: '/auction', label: 'Mega Auction', Icon: TrophyIcon },
  { href: '/blitz', label: '10s Blitz', Icon: BoltIcon },
];

export function BroadcastHeader() {
  const pathname = usePathname();
  const { hub, toast } = useApp();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const gamesMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSoundEnabled(sfx.syncPreference());
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setGamesOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!gamesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGamesOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (gamesMenuRef.current && !gamesMenuRef.current.contains(e.target as Node)) {
        setGamesOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [gamesOpen]);

  const user = hub?.user;
  const claimable = (hub?.quests || []).filter((q) => q.ready && !q.claimed).length;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname === `${href}/`;
  };

  const isGameActive = MODE_NAV.some((m) => isActive(m.href));

  return (
    <header className={`broadcast-header ${scrolled ? 'scrolled' : ''}`}>
      <div className="header-inner header-single-row">
        <div className="header-left">
          <Link href="/" className="brand-btn" aria-label="Stumped Home" onClick={() => sfx.paperFlip()}>
            <div className="brand-crest">
              <StumpsIcon size={20} />
            </div>
            <span className="brand-title">STUMPED</span>
          </Link>

          <nav className="header-inline-nav" aria-label="Primary navigation">
            <Link
              href="/"
              className={`nav-btn ${isActive('/') ? 'active' : ''}`}
              onClick={() => sfx.paperFlip()}
            >
              <HubIcon size={16} />
              <span>Hub</span>
            </Link>

            <div className="header-dropdown-wrap" ref={gamesMenuRef}>
              <button
                type="button"
                className={`nav-btn ${isGameActive ? 'active' : ''}`}
                aria-expanded={gamesOpen}
                aria-haspopup="menu"
                onClick={() => {
                  sfx.paperFlip();
                  setGamesOpen((prev) => !prev);
                }}
              >
                <GridIcon size={16} />
                <span>Games</span>
                <span className="nav-caret" aria-hidden="true">▾</span>
              </button>

              {gamesOpen && (
                <div className="header-dropdown" role="menu" aria-label="Game modes">
                  {MODE_NAV.map(({ href, label, Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      role="menuitem"
                      className={`header-dropdown-item ${isActive(href) ? 'active' : ''}`}
                      onClick={() => {
                        sfx.paperFlip();
                        setGamesOpen(false);
                      }}
                    >
                      <Icon size={16} />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {PRIMARY_NAV.slice(1).map(({ href, label, Icon, isQuests }) => (
              <Link
                key={href}
                href={href}
                className={`nav-btn ${isActive(href) ? 'active' : ''}`}
                onClick={() => sfx.paperFlip()}
              >
                <Icon size={16} />
                <span>{label}</span>
                {isQuests && claimable > 0 && <span className="nav-badge">{claimable}</span>}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hud-cluster">
          <div className="hud-pill mono" title="Daily streak and credits">
            <span>{user ? `${user.streak}d` : '0d'}</span>
            <span style={{ color: 'var(--line)' }}>·</span>
            <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
              {user ? `${user.coins.toLocaleString()} CR` : '0 CR'}
            </span>
          </div>

          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="btn btn-ghost header-account-btn" type="button" onClick={() => sfx.paperFlip()}>
                <UserIcon size={16} />
                <span className="header-account-label">Sign in</span>
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button className="btn btn-primary header-account-btn" type="button" onClick={() => sfx.click()}>
                <span>Join</span>
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <UserButton />
          </Show>

          <button
            className="btn btn-ghost btn-icon"
            type="button"
            aria-label="Toggle sound"
            onClick={() => {
              const on = sfx.toggle();
              setSoundEnabled(on);
              toast(on ? 'Audio on' : 'Audio muted');
            }}
          >
            {soundEnabled ? <SoundOnIcon size={16} /> : <SoundOffIcon size={16} />}
          </button>

          <button
            className="btn btn-ghost btn-icon header-mobile-toggle"
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => {
              sfx.paperFlip();
              setMobileMenuOpen((prev) => !prev);
            }}
          >
            {mobileMenuOpen ? <XIcon size={16} /> : <GridIcon size={16} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav className="header-mobile-drawer" aria-label="Mobile navigation">
          <div className="header-mobile-group">
            {PRIMARY_NAV.map(({ href, label, Icon, isQuests }) => (
              <Link
                key={href}
                href={href}
                className={`nav-btn ${isActive(href) ? 'active' : ''}`}
                onClick={() => sfx.paperFlip()}
              >
                <Icon size={16} />
                <span>{label}</span>
                {isQuests && claimable > 0 && <span className="nav-badge">{claimable}</span>}
              </Link>
            ))}
          </div>
          <div className="header-mobile-group">
            {MODE_NAV.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className={`nav-btn ${isActive(href) ? 'active' : ''}`}
                onClick={() => sfx.paperFlip()}
              >
                <Icon size={16} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
      )}

      <div
        className="header-scroll-progress"
        aria-hidden="true"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />
    </header>
  );
}
