'use client';

import React, { useEffect, useState } from 'react';
import { teamTheme } from '@/lib/teams';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const clientPhotoCache = new Map<string, Promise<string | null>>();

function fetchPhoto(name: string): Promise<string | null> {
  if (clientPhotoCache.has(name)) return clientPhotoCache.get(name)!;
  const p = fetch(`${API_BASE}/api/player-photo?name=${encodeURIComponent(name)}`)
    .then((r) => (r.ok ? r.json() : { url: null }))
    .then((d: { url?: string | null }) => d?.url ?? null)
    .catch(() => null);
  clientPhotoCache.set(name, p);
  return p;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function PlayerAvatar({
  name,
  team,
  size = 50,
}: {
  name: string;
  team?: string | null;
  size?: number;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [imgErr, setImgErr] = useState(false);
  const t = teamTheme(team);

  useEffect(() => {
    let alive = true;
    setImgErr(false);
    fetchPhoto(name).then((res) => {
      if (alive) setUrl(res);
    });
    return () => {
      alive = false;
    };
  }, [name]);

  if (url && !imgErr) {
    return (
      <img
        src={url}
        alt={name}
        width={size}
        height={size}
        onError={() => setImgErr(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          objectPosition: 'top center',
          border: `2px solid ${t.accent}`,
          background: t.primary,
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: `2px solid ${t.accent}`,
        background: `linear-gradient(145deg, ${t.primary}, #091128)`,
        color: t.text,
        display: 'grid',
        placeItems: 'center',
        fontWeight: 900,
        fontSize: Math.round(size * 0.34),
        flexShrink: 0,
      }}
      aria-label={name}
    >
      {initialsOf(name)}
    </div>
  );
}
