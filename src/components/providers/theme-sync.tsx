'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import type { ThemePreference } from '@/types/domain';

interface ThemeSyncProps {
  persistedTheme: ThemePreference;
}

/**
 * Synchronizes the user's database-persisted theme preference (`user_settings.theme`)
 * with `next-themes` across devices.
 */
export function ThemeSync({ persistedTheme }: ThemeSyncProps) {
  const { setTheme } = useTheme();
  const lastSyncedRef = React.useRef<ThemePreference | null>(null);

  React.useEffect(() => {
    if (lastSyncedRef.current !== persistedTheme) {
      lastSyncedRef.current = persistedTheme;
      setTheme(persistedTheme);
    }
  }, [persistedTheme, setTheme]);

  return null;
}
