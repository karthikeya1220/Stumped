import React from 'react';

interface IconProps {
  size?: number;
}

function SvgIcon({ size = 18, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const StumpsIcon = ({ size = 22 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect x="7" y="6" width="2.6" height="20" rx="1" fill="#4F91CD" />
    <rect x="14.7" y="6" width="2.6" height="20" rx="1" fill="#4F91CD" />
    <rect x="22.4" y="6" width="2.6" height="20" rx="1" fill="#4F91CD" />
    <rect x="6" y="4.5" width="9" height="2" rx="1" fill="#F5A623" />
    <rect x="17" y="4.5" width="9" height="2" rx="1" fill="#F5A623" />
    <circle cx="24" cy="22" r="4.5" fill="#F5A623" stroke="#070E1E" strokeWidth="1.5" />
  </svg>
);

export const HubIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M3 10.5L12 3l9 7.5" />
    <path d="M5 9.5V20a1 1 0 001 1h12a1 1 0 001-1V9.5" />
    <path d="M9 21v-6h6v6" />
  </SvgIcon>
);

export const WordleIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </SvgIcon>
);

export const GridIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
  </SvgIcon>
);

export const PathIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <circle cx="5" cy="18" r="2.5" />
    <circle cx="12" cy="7" r="2.5" />
    <circle cx="19" cy="16" r="2.5" />
    <path d="M6.8 16.1l3.6-6.9M13.7 8.9l3.6 5.2" />
  </SvgIcon>
);

export const TriviaIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 014.8.8c0 1.7-2.3 2.2-2.3 3.7" />
    <circle cx="12" cy="17.5" r=".7" fill="currentColor" />
  </SvgIcon>
);

export const TitleRunIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M12 2l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 15.4 6.7 18.1l1-5.8-4.2-4.1 5.9-.9L12 2z" />
  </SvgIcon>
);

export const BoltIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
  </SvgIcon>
);

export const TrophyIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M6 4h12v5a6 6 0 01-12 0V4z" />
    <path d="M6 6H3v2a3 3 0 003 3M18 6h3v2a3 3 0 01-3 3" />
    <path d="M12 15v5M8 20h8" />
  </SvgIcon>
);

export const FlameIcon = ({ size = 16 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M12 2c1.5 3.5 5 5.5 5 10a5 5 0 11-10 0c0-2.5 1.2-4.5 2.5-6 .2 1.8 1.2 2.8 2.5 3 0-2.5-.5-5 0-7z" />
  </SvgIcon>
);

export const UserIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0116 0" />
  </SvgIcon>
);

export const SoundOnIcon = ({ size = 18 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M11 5L6 9H2v6h4l5 4V5z" />
    <path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14" />
  </SvgIcon>
);

export const SoundOffIcon = ({ size = 18 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M11 5L6 9H2v6h4l5 4V5z" />
    <path d="M22 9l-6 6M16 9l6 6" />
  </SvgIcon>
);

export const SearchIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <circle cx="11" cy="11" r="7" />
    <path d="M21 21l-4.3-4.3" />
  </SvgIcon>
);

export const CheckIcon = ({ size = 16 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M5 13l4 4L19 7" />
  </SvgIcon>
);

export const XIcon = ({ size = 16 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M18 6L6 18M6 6l12 12" />
  </SvgIcon>
);

export const ShareIcon = ({ size = 16 }: IconProps) => (
  <SvgIcon size={size}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
  </SvgIcon>
);

export const RefreshIcon = ({ size = 16 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M21 12a9 9 0 11-2.6-6.4" />
    <path d="M21 3v6h-6" />
  </SvgIcon>
);

export const ArrowUpIcon = ({ size = 13 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </SvgIcon>
);

export const ArrowDownIcon = ({ size = 13 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </SvgIcon>
);

export const ChartIcon = ({ size = 17 }: IconProps) => (
  <SvgIcon size={size}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </SvgIcon>
);

export const TEAM_DOTS: Record<string, string> = {
  CSK: '#FACC15',
  MI: '#3B82F6',
  RCB: '#EF4444',
  KKR: '#A855F7',
  SRH: '#F97316',
  DC: '#38BDF8',
  RR: '#F472B6',
  PBKS: '#FB7185',
  GT: '#2DD4BF',
  LSG: '#60A5FA',
  DCH: '#94A3B8',
  PWI: '#38BDF8',
  GL: '#FB923C',
  RPS: '#E879F9',
  KTK: '#FBBF24',
};

export function TeamPill({ code }: { code: string }) {
  const dot = TEAM_DOTS[code] || '#4F91CD';
  return (
    <span className="team-pill">
      <span className="team-dot" style={{ background: dot }} />
      <span>{code}</span>
    </span>
  );
}
