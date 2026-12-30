import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: 'light',
    resolvedTheme: 'light',
    setTheme: vi.fn(),
  }),
}));

vi.mock('@/lib/pulse/alert-sounds', () => ({
  startRepeatingWebPulseAlertSound: vi.fn(),
  stopWebPulseAlertSound: vi.fn(),
}));

vi.mock('@/features/auth/actions', () => ({
  signOutAction: vi.fn(),
}));

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { HeroInteractivePreview } from '@/features/website/components/hero-interactive-preview';
import { WebsiteFaq, WEBSITE_FAQ_ITEMS } from '@/features/website/components/website-faq';
import { WebsiteHeader } from '@/features/website/components/website-header';
import { isProtectedPageRoute } from '@/lib/security/routes';

describe('LIFELOG Public Website', () => {
  it('keeps public website and legal routes accessible while keeping app & admin routes protected', () => {
    expect(isProtectedPageRoute('/')).toBe(false);
    expect(isProtectedPageRoute('/welcome')).toBe(false);
    expect(isProtectedPageRoute('/privacy')).toBe(false);
    expect(isProtectedPageRoute('/terms')).toBe(false);

    expect(isProtectedPageRoute('/home')).toBe(true);
    expect(isProtectedPageRoute('/admin')).toBe(true);
    expect(isProtectedPageRoute('/admin/users')).toBe(true);
  });

  it('configures robots.txt and sitemap.xml to index only public pages and hide private/admin paths', () => {
    const robotsConfig = robots();
    const firstRule = Array.isArray(robotsConfig.rules)
      ? robotsConfig.rules[0]
      : robotsConfig.rules;

    expect(firstRule?.allow).toEqual(expect.arrayContaining(['/', '/privacy', '/terms']));
    expect(firstRule?.disallow).toEqual(
      expect.arrayContaining(['/admin', '/api', '/home', '/timeline', '/pulse', '/vault', '/settings'])
    );

    const urls = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(urls).toEqual(['/', '/welcome', '/privacy', '/terms']);
  });

  it('switches cleanly across all 4 interactive hero preview tabs', () => {
    render(<HeroInteractivePreview />);

    expect(screen.getByText(/Interactive Preview · Example Data/i)).toBeInTheDocument();
    expect(screen.getByText(/Morning run along the seawall/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Year' }));
    expect(screen.getByText(/Moved into the new studio workspace/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Quick Capture/i }));
    expect(
      screen.getByText(/Tomorrow 9:00 AM remind me to review my project proposal/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /LIFE PULSE 2\.0/i }));
    expect(screen.getByText(/LIFE PULSE 2\.0 · LIVE ALERT/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play Selected Chime/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Memory Vault/i }));
    expect(screen.getByText(/Signed URLs Only/i)).toBeInTheDocument();
  });

  it('toggles FAQ accordion items with accessible aria-expanded attributes', () => {
    render(<WebsiteFaq />);

    const firstTrigger = screen.getByRole('button', { name: WEBSITE_FAQ_ITEMS[0]!.question });
    const secondTrigger = screen.getByRole('button', { name: WEBSITE_FAQ_ITEMS[1]!.question });

    expect(firstTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(secondTrigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(secondTrigger);
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(secondTrigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('renders session-aware header CTAs for guests vs authenticated admins', () => {
    const { rerender } = render(<WebsiteHeader sessionState="signedOut" isAdmin={false} />);
    expect(screen.getByRole('link', { name: /Sign Up/i })).toHaveAttribute('href', '/signup');
    expect(screen.getByRole('link', { name: /Sign In/i })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', { name: /Admin Ops/i })).not.toBeInTheDocument();

    rerender(<WebsiteHeader sessionState="ready" isAdmin={true} />);
    expect(screen.getByRole('link', { name: /Open LIFELOG/i })).toHaveAttribute('href', '/home');
    expect(screen.getByRole('link', { name: /Admin Ops/i })).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('button', { name: /Sign Out/i })).toBeInTheDocument();
  });
});
