import { ClerkClientProvider } from '@/components/ClerkClientProvider';
import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Patrick_Hand } from 'next/font/google';
import './globals.css';
import { AccountModal } from '@/components/AccountModal';
import { AppProvider } from '@/components/AppProvider';
import { BroadcastHeader } from '@/components/BroadcastHeader';
import { GuestPlayGate } from '@/components/GuestPlayGate';

const patrickHand = Patrick_Hand({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-patrick-hand',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-jetbrains',
});

export const metadata: Metadata = {
  title: 'Stumped — Daily IPL Cricket Games',
  description: 'Daily IPL cricket puzzles, 3x3 Immaculate Grid, Franchise Path, Trivia, and Title Run Dynasty.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Stumped',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F2EDE2',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${patrickHand.variable} ${dmSans.variable} ${jetbrains.variable}`}>
      <body>
        <ClerkClientProvider>
          <AppProvider>
          <BroadcastHeader />
          <main id="app-viewport" className="main-viewport" tabIndex={-1}>
            <GuestPlayGate>{children}</GuestPlayGate>
          </main>
          <footer className="site-footer">
          <div className="footer-inner">
          <div>
          <strong>Stumped</strong> · Server-authoritative IPL daily puzzles · Cricsheet 2008–2026 dataset
          </div>
          <div className="mono" style={{ fontSize: '0.75rem' }}>
          Clues: <span style={{ color: 'var(--exact-edge)' }}>Exact</span> ·{' '}
          <span style={{ color: 'var(--close-edge)' }}>Close</span> ·{' '}
          <span style={{ color: 'var(--ink-3)' }}>Miss</span>
          </div>
          </div>
          </footer>
          <AccountModal />
          </AppProvider>
        </ClerkClientProvider>
      </body>
    </html>
  );
}
