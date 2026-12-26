import { Analytics } from '@vercel/analytics/next';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

import { THEME_SCRIPT } from '@/lib/themeScript';
import './globals.css';

const display = localFont({
  src: '../fonts/funnel-display.woff2',
  weight: '300 800',
  variable: '--font-funnel-display',
});
const sans = localFont({
  src: '../fonts/funnel-sans.woff2',
  weight: '300 800',
  variable: '--font-funnel-sans',
});

export const metadata: Metadata = {
  title: 'Phone Dock: turn your phone into a dock for your Mac',
  description:
    'Turn your Android phone sideways and get eight big keys for the apps on your Mac. Tap one and it opens.',
  openGraph: { title: 'Phone Dock', description: 'Turn your phone. Get a dock for your Mac.' },
};

export const viewport: Viewport = { themeColor: '#111316' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="bg-desk font-sans text-lg leading-[1.55] text-ink">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
