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

export function StumpsEmblem({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="7" y="6" width="2.6" height="20" rx="1" fill="#4F91CD" />
      <rect x="14.7" y="6" width="2.6" height="20" rx="1" fill="#4F91CD" />
      <rect x="22.4" y="6" width="2.6" height="20" rx="1" fill="#4F91CD" />
      <rect x="6" y="4.5" width="9" height="2" rx="1" fill="#F5A623" />
      <rect x="17" y="4.5" width="9" height="2" rx="1" fill="#F5A623" />
      <circle cx="24" cy="22" r="4.5" fill="#F5A623" stroke="#070E1E" strokeWidth="1.5" />
    </svg>
  );
}
