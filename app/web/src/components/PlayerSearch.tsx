'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { TeamPill } from '@/lib/icons';

export function PlayerSearch({
  placeholder = 'Search IPL cricketer...',
  disabled = false,
  autoFocus = false,
  onSelect,
}: {
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onSelect: (player: any) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !disabled) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await api.searchPlayers(q);
        setResults(data.players || []);
        setActiveIdx((data.players || []).length ? 0 : -1);
      } catch {
        setResults([]);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [query]);

  function pick(player: any) {
    setQuery('');
    setResults([]);
    onSelect(player);
  }

  return (
    <div className="search-wrap">
      <div className="search-input-row">
        <span className="search-icon">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="text"
          className="search-input"
          placeholder={placeholder}
          disabled={disabled}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (!results.length) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIdx((i) => (i + 1) % results.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIdx((i) => (i - 1 + results.length) % results.length);
            } else if (e.key === 'Enter' && activeIdx >= 0) {
              e.preventDefault();
              pick(results[activeIdx]);
            }
          }}
        />
      </div>

      {results.length > 0 && (
        <div className="search-dropdown">
          {results.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className={`search-option ${idx === activeIdx ? 'highlighted' : ''}`}
              onClick={() => pick(p)}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{p.name}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
                  {p.country} · {p.role} · Debut {p.debut}
                </div>
              </div>
              <TeamPill code={p.team} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
