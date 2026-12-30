import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { QueryProvider } from '@/components/providers/query-provider';
import { ThemeProvider } from '@/components/providers/theme-provider';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'LIFELOG — Your Life, Remembered.',
    template: '%s · LIFELOG',
  },
  description:
    'Private, AI-powered personal timeline and life management system connecting your past, present, and future.',
  applicationName: 'LIFELOG',
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    siteName: 'LIFELOG',
    title: 'LIFELOG — Your Life, Remembered.',
    description:
      'Private chronological timeline uniting personal memories, daily activities, durable LIFE PULSE reminders, and optional grounded AI.',
  },
  twitter: {
    card: 'summary',
    title: 'LIFELOG — Your Life, Remembered.',
    description:
      'Private chronological timeline uniting personal memories, daily activities, durable LIFE PULSE reminders, and optional grounded AI.',
  },
  icons: {
    icon: [
      { url: '/icons/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable}`}
    >
      <body className="font-sans antialiased bg-canvas text-ink selection:bg-accent selection:text-accent-foreground">
        <ThemeProvider>
          <QueryProvider>{children}</QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
