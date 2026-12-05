'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useApp } from './AppProvider';
import { sfx } from '@/lib/audio';
import { StumpsEmblem } from '@/lib/icons';

const LEFT_NAV = [
  { href: '/', label: 'Hub' },
  { href: '/quests', label: 'Quests' },
  { href: '/standings', label: 'Standings' },
  { href: '/archive', label: 'Stats & Archive' },
];

const GAME_NAV = [
  { href: '/wordle', label: 'Wordle' },
  { href: '/grid', label: '3×3 Grid' },
  { href: '/path', label: 'Path' },
  { href: '/trivia', label: 'Trivia' },
  { href: '/titlerun', label: 'Title Run' },
];

export function BroadcastHeader() {
  const pathname = usePathname();
  const { hub, countdown, openAccount, toast } = useApp();
  const [soundOn, setSoundOn] = useState(sfx.enabled);

  const user = hub?.user;
  const summary = hub?.summary || {};
  const modes = ['wordle', 'grid', 'path', 'trivia'];
  const doneCount = modes.filter((m) => summary[m]?.finished).length;
  const claimable = (hub?.quests || []).filter((q: any) => q.ready && !q.claimed).length;

  const pct = user ? Math.min(100, Math.round((user.xpIntoLevel / Math.max(1, user.xpForLevel)) * 100)) : 0;

  return (
    <header className="broadcast-header">
      <div className="header-inner">
        <div className="header-top">
          <Link href="/" className="brand-link" onClick={() => sfx.click()}>
            <div className="brand-crest">
              <StumpsEmblem size={24} />
            </div>
            <div>
              <div className="brand-title">
                STUMP<span>ED</span>
              </div>
              <div className="brand-sub">Daily IPL Cricket Arena · 2008–2026</div>
            </div>
          </Link>

          <div className="telemetry-strip">
            <div>
              <div className="telemetry-label">IST Reset</div>
              <div className="telemetry-value">{countdown}</div>
            </div>
            <div className="telemetry-divider" />
            <div>
              <div className="telemetry-label">Daily Sweep</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <div className="sweep-pips">
                  {modes.map((m) => (
                    <span key={m} className={`sweep-pip ${summary[m]?.finished ? 'done' : ''}`} title={m} />
                  ))}
                </div>
                <span className="telemetry-value" style={{ color: 'var(--accent)' }}>
                  {doneCount}/4
                </span>
              </div>
            </div>
          </div>

          <div className="hud-cluster">
            {user && (
              <>
                <div className="hud-pill hud-xp">
                  <div className="hud-xp-row">
                    <span style={{ color: 'var(--sky)' }}>
                      Lv.{user.level} · {user.title}
                    </span>
                    <span className="mono" style={{ color: 'var(--ink-3)' }}>
                      {user.xpIntoLevel}/{user.xpForLevel}
                    </span>
                  </div>
                  <div className="xp-track">
                    <div className="xp-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="hud-pill" title="Daily Streak">
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                    {user.streak}d
                  </span>
                </div>

                <div className="hud-pill">
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--sky)' }}>
                    {user.dp.toLocaleString()}
                  </span>
                  <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem', fontWeight: 700 }}>DP</span>
                  <span style={{ color: 'var(--line-strong)' }}>|</span>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                    {user.coins.toLocaleString()}
                  </span>
                  <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem', fontWeight: 700 }}>CR</span>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                  onClick={openAccount}
                >
                  {user.handle}
                  {user.isGuest ? ' (Guest)' : ''}
                </button>
              </>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Toggle sound"
              onClick={() => {
                const on = sfx.toggle();
                setSoundOn(on);
                toast(on ? 'Broadcast audio on' : 'Broadcast audio muted');
              }}
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
          </div>
        </div>

        <nav className="header-nav" aria-label="Primary navigation">
          <div className="nav-group">
            {LEFT_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-btn ${pathname === item.href ? 'active' : ''}`}
                onClick={() => sfx.click()}
              >
                <span>{item.label}</span>
                {item.href === '/quests' && claimable > 0 && <span className="nav-badge">{claimable}</span>}
              </Link>
            ))}
          </div>
          <div className="nav-group">
            {GAME_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-btn ${pathname === item.href ? 'active' : ''}`}
                onClick={() => sfx.click()}
              >
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
