export interface IplTeamTheme {
  code: string;
  name: string;
  primary: string;
  accent: string;
  text: string;
}

export const IPL_TEAMS: Record<string, IplTeamTheme> = {
  CSK: { code: 'CSK', name: 'Chennai Super Kings', primary: '#FDB913', accent: '#0A4595', text: '#10204a' },
  MI: { code: 'MI', name: 'Mumbai Indians', primary: '#004BA0', accent: '#D1AB3E', text: '#ffffff' },
  RCB: { code: 'RCB', name: 'Royal Challengers Bengaluru', primary: '#D11D26', accent: '#E7B84C', text: '#ffffff' },
  KKR: { code: 'KKR', name: 'Kolkata Knight Riders', primary: '#3A225D', accent: '#D4AF37', text: '#F6E7B4' },
  DC: { code: 'DC', name: 'Delhi Capitals', primary: '#17479E', accent: '#EF1B23', text: '#ffffff' },
  PBKS: { code: 'PBKS', name: 'Punjab Kings', primary: '#ED1B24', accent: '#D1AB3E', text: '#ffffff' },
  RR: { code: 'RR', name: 'Rajasthan Royals', primary: '#EA1A85', accent: '#254AA5', text: '#ffffff' },
  SRH: { code: 'SRH', name: 'Sunrisers Hyderabad', primary: '#FF822A', accent: '#111827', text: '#111827' },
  GT: { code: 'GT', name: 'Gujarat Titans', primary: '#1B2133', accent: '#B89B5E', text: '#F8E3A3' },
  LSG: { code: 'LSG', name: 'Lucknow Super Giants', primary: '#0057E2', accent: '#FF6B00', text: '#ffffff' },
  DCH: { code: 'DCH', name: 'Deccan Chargers', primary: '#203A6B', accent: '#D4AF37', text: '#ffffff' },
  PWI: { code: 'PWI', name: 'Pune Warriors India', primary: '#1E3A5F', accent: '#38BDF8', text: '#ffffff' },
  GL: { code: 'GL', name: 'Gujarat Lions', primary: '#EA580C', accent: '#FACC15', text: '#ffffff' },
  RPS: { code: 'RPS', name: 'Rising Pune Supergiant', primary: '#6B21A8', accent: '#EC4899', text: '#ffffff' },
  KTK: { code: 'KTK', name: 'Kochi Tuskers Kerala', primary: '#EA580C', accent: '#4C1D95', text: '#ffffff' },
};

export const FRANCHISE_LIST = ['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'].map(
  (c) => IPL_TEAMS[c],
);

export function teamTheme(code?: string | null): IplTeamTheme {
  if (!code) return { code: 'IPL', name: 'IPL', primary: '#1E293B', accent: '#FBBF24', text: '#F8FAFC' };
  const upper = code.toUpperCase();
  return IPL_TEAMS[upper] ?? { code: upper, name: upper, primary: '#1E293B', accent: '#FBBF24', text: '#F8FAFC' };
}
