import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const setThemeMock = vi.fn();

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: 'dark',
    resolvedTheme: 'dark',
    setTheme: setThemeMock,
  }),
}));

import { ThemeToggle } from '@/components/layout/theme-toggle';

describe('ThemeToggle', () => {
  it('renders accessible Light, Dark, and System theme buttons and switches theme', () => {
    render(<ThemeToggle />);

    const group = screen.getByRole('group', { name: /theme mode/i });
    expect(group).toBeInTheDocument();

    const lightButton = screen.getByRole('button', { name: /use light theme/i });
    const darkButton = screen.getByRole('button', { name: /use dark theme/i });
    const systemButton = screen.getByRole('button', { name: /use system theme/i });

    expect(darkButton).toHaveAttribute('aria-pressed', 'true');
    expect(lightButton).toHaveAttribute('aria-pressed', 'false');
    expect(systemButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(lightButton);
    expect(setThemeMock).toHaveBeenCalledWith('light');
  });

  it('renders a simplified single-button dark/light toggle in compact mode', () => {
    setThemeMock.mockClear();
    render(<ThemeToggle compact />);

    const btn = screen.getByRole('button', { name: /switch to light mode/i });
    fireEvent.click(btn);
    expect(setThemeMock).toHaveBeenCalledWith('light');
  });
});
