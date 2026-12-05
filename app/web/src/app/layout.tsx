import type { Metadata } from 'next';
import { Barlow_Condensed, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/components/AppProvider';
import { BroadcastHeader } from '@/components/BroadcastHeader';

const barlow = Barlow_Condensed({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-barlow' });
const dmSans = DM_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-dm-sans' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-jetbrains' });

export const metadata: Metadata = {
  title: 'STUMPED — Daily IPL Cricket Games',
  description: 'Daily IPL cricket puzzles, 3x3 Immaculate Grid, Franchise Path, Trivia, and 11-player Title Run Dynasty.',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${barlow.variable} ${dmSans.variable} ${jetbrains.variable}`}>
      <body>
        <AppProvider>
          <BroadcastHeader />
          <main className="main-viewport">{children}</main>
          <footer className="site-footer">
            <div className="footer-inner">
              <div>
                <strong>STUMPED</strong> · MERN + Next.js IPL Daily Arena · Cricsheet 2008–2026 dataset
              </div>
              <div className="mono" style={{ fontSize: '0.75rem' }}>
                Clues: <span style={{ color: 'var(--exact-edge)' }}>Exact</span> ·{' '}
                <span style={{ color: 'var(--close-edge)' }}>Close</span> ·{' '}
                <span style={{ color: 'var(--ink-3)' }}>Miss</span>
              </div>
            </div>
          </footer>
        </AppProvider>
      </body>
    </html>
  );
}
