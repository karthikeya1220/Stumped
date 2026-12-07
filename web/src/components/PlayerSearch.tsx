'use client';

import React, { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { SearchIcon, TeamPill } from '@/lib/icons';
import type { PlayerSummary } from '@/lib/types';

interface PlayerSearchProps {
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onSelect: (player: PlayerSummary) => void;
}

export function PlayerSearch({
  placeholder = 'Search IPL cricketer...',
  disabled = false,
  autoFocus = false,
  onSelect,
}: PlayerSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerSummary[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (autoFocus) {
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (val: string) => {
    setQuery(val);
    const q = val.trim();
    if (timerRef.current) clearTimeout(timerRef.current);
    if (q.length < 2) {
      setResults([]);
      setActiveIdx(-1);
      return;
    }
    timerRef.current = setTimeout(async () => {
      try {
        const data = await api.searchPlayers(q);
        const list = data.players || [];
        setResults(list);
        setActiveIdx(list.length ? 0 : -1);
      } catch {
        setResults([]);
        setActiveIdx(-1);
      }
    }, 120);
  };

  const pick = (player: PlayerSummary) => {
    setResults([]);
    setActiveIdx(-1);
    setQuery('');
    onSelect(player);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      pick(results[activeIdx]);
    }
  };

  return (
    <div className="search-wrap">
      <div className="search-input-row">
        <span className="search-icon">
          <SearchIcon size={17} />
        </span>
        <input
          ref={inputRef}
          type="text"
          className="search-input"
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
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
