import * as React from 'react';
import type { Metadata } from 'next';
import { LivingTimelineView } from '@/features/timeline/components/living-timeline-view';

export const metadata: Metadata = {
  title: 'Living Timeline',
};

export default function TimelinePage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-48 rounded bg-surface animate-pulse" />
          <div className="h-64 rounded-lg border border-line bg-surface animate-pulse" />
        </div>
      }
    >
      <LivingTimelineView />
    </React.Suspense>
  );
}
