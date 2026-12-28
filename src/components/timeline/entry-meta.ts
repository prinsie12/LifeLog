import {
  Bookmark,
  BookOpen,
  Calendar,
  CheckSquare,
  Flag,
  Target,
} from 'lucide-react';
import type { TimelineEntryStatus, TimelineEntryType } from '@/types/domain';

export const ENTRY_TYPE_META: Record<
  TimelineEntryType,
  {
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  memory: { label: 'Memory', Icon: Bookmark },
  activity: { label: 'Activity', Icon: CheckSquare },
  event: { label: 'Event', Icon: Calendar },
  goal: { label: 'Goal', Icon: Target },
  reflection: { label: 'Reflection', Icon: BookOpen },
  milestone: { label: 'Milestone', Icon: Flag },
};

export const ENTRY_STATUS_META: Record<
  TimelineEntryStatus,
  {
    label: string;
    badgeVariant: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  }
> = {
  planned: { label: 'Planned', badgeVariant: 'neutral' },
  in_progress: { label: 'In progress', badgeVariant: 'accent' },
  completed: { label: 'Completed', badgeVariant: 'success' },
  skipped: { label: 'Skipped', badgeVariant: 'warning' },
  archived: { label: 'Archived', badgeVariant: 'neutral' },
};
