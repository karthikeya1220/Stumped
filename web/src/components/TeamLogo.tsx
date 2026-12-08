'use client';

import React, { useState } from 'react';
import { teamTheme } from '@/lib/teams';

const OFFICIAL_LOGOS = new Set(['CSK', 'DC', 'GT', 'KKR', 'LSG', 'MI', 'PBKS', 'RR', 'RCB', 'SRH']);

export function TeamLogo({ code, size = 44 }: { code: string; size?: number }) {
  const t = teamTheme(code);
  const [imgFailed, setImgFailed] = useState(false);

  if (OFFICIAL_LOGOS.has(t.code) && !imgFailed) {
    return (
      <img
        src={`/logos/${t.code}.svg`}
        alt={t.name}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          flexShrink: 0,
          filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.45))',
        }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 44"
      fill="none"
      aria-label={t.name}
      style={{ flexShrink: 0, filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.4))' }}
    >
      <path
        d="M20 2L36 8V21C36 31.5 28.8 39.2 20 42C11.2 39.2 4 31.5 4 21V8L20 2Z"
        fill={t.primary}
        stroke={t.accent}
        strokeWidth="2.4"
      />
      <text
        x="20"
        y="27"
        textAnchor="middle"
        fill={t.text}
        fontSize={t.code.length > 3 ? '9.5' : '11'}
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
        letterSpacing="0.5"
      >
        {t.code}
      </text>
    </svg>
  );
}
