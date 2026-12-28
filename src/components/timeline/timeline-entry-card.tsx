'use client';

import {
  CalendarClock,
  Check,
  Image as ImageIcon,
  Mic,
  RotateCcw,
} from 'lucide-react';
import { ENTRY_STATUS_META, ENTRY_TYPE_META } from '@/components/timeline/entry-meta';
import { Badge } from '@/components/ui/badge';
import {
  formatShortDateInTimeZone,
  formatTimeInTimeZone,
} from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';
import type { TimelineEntryItem } from '@/types/domain';

interface TimelineEntryCardProps {
  entry: TimelineEntryItem;
  timeZone: string;
  horizon?: 'past' | 'present' | 'future';
  compact?: boolean;
  showDateLabel?: boolean;
  onOpen: (id: string) => void;
  onToggleComplete?: (id: string) => void;
  onRescheduleRequest?: (entry: TimelineEntryItem) => void;
  onRestore?: (id: string) => void;
}

export function TimelineEntryCard({
  entry,
  timeZone,
  horizon = 'present',
  compact = false,
  showDateLabel = false,
  onOpen,
  onToggleComplete,
  onRescheduleRequest,
  onRestore,
}: TimelineEntryCardProps) {
  const typeMeta = ENTRY_TYPE_META[entry.type];
  const statusMeta = ENTRY_STATUS_META[entry.status];
  const TypeIcon = typeMeta.Icon;

  const isCompleted = entry.status === 'completed';
  const isUnfinishedPastActivity =
    horizon === 'past' &&
    entry.type === 'activity' &&
    !entry.archivedAt &&
    (entry.status === 'planned' || entry.status === 'in_progress');

  const photoCount = entry.attachments.filter((a) => a.kind === 'image').length;
  const audioCount = entry.attachments.filter((a) => a.kind === 'audio').length;

  return (
    <article
      className={cn(
        'group relative rounded-lg border transition-colors',
        entry.archivedAt
          ? 'border-line/70 bg-surface/50 opacity-80'
          : isUnfinishedPastActivity
            ? 'border-status-warning-border/80 bg-surface hover:border-status-warning'
            : 'border-line bg-surface hover:border-line-strong hover:bg-surface-elevated',
        compact ? 'p-3' : 'p-4'
      )}
    >
      <div className="flex items-start gap-3">
        {/* Completion toggle for activities, type icon anchor for all other entries */}
        {entry.type === 'activity' && !entry.archivedAt && onToggleComplete ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleComplete(entry.id);
            }}
            aria-label={isCompleted ? `Mark "${entry.title}" incomplete` : `Complete "${entry.title}"`}
            aria-pressed={isCompleted}
            className={cn(
              'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer',
              isCompleted
                ? 'border-status-success bg-status-success text-white'
                : 'border-line-strong bg-canvas hover:border-accent'
            )}
          >
            {isCompleted && <Check className="size-3.5" aria-hidden="true" />}
          </button>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border',
              horizon === 'present'
                ? 'border-status-info-border bg-accent-soft text-accent'
                : 'border-line bg-canvas text-ink-secondary'
            )}
          >
            <TypeIcon className="size-3.5" />
          </span>
        )}

        {/* Main clickable content */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-ink-muted">
              {showDateLabel ? `${formatShortDateInTimeZone(entry.startAt, timeZone)} · ` : ''}
              {entry.isAllDay ? 'All day' : formatTimeInTimeZone(entry.startAt, timeZone)}
            </span>
            <Badge variant="neutral" className="px-2 py-0 text-[11px]">
              {typeMeta.label}
            </Badge>
            {(entry.type === 'activity' || entry.status !== 'completed') && (
              <Badge variant={statusMeta.badgeVariant} className="px-2 py-0 text-[11px]">
                {statusMeta.label}
              </Badge>
            )}
            {entry.isDraft && (
              <Badge variant="warning" className="px-2 py-0 text-[11px]">
                Draft
              </Badge>
            )}
            {isUnfinishedPastActivity && (
              <span className="text-[11px] font-medium text-status-warning">
                Original date preserved
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpen(entry.id)}
            className="block w-full text-left focus-visible:rounded cursor-pointer"
          >
            <h3
              className={cn(
                'text-sm font-medium text-ink group-hover:text-accent transition-colors',
                isCompleted && entry.type === 'activity' && 'line-through text-ink-secondary'
              )}
            >
              {entry.title}
            </h3>
            {!compact && entry.content && (
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary line-clamp-2">
                {entry.content}
              </p>
            )}
          </button>

          {/* Tags, media indicators & explicit actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {entry.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-canvas border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                >
                  #{tag}
                </span>
              ))}
              {photoCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-canvas border border-line px-1.5 py-0.5 text-[10px] text-ink-secondary">
                  <ImageIcon className="size-3" aria-hidden="true" />
                  {photoCount}
                </span>
              )}
              {audioCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-canvas border border-line px-1.5 py-0.5 text-[10px] text-ink-secondary">
                  <Mic className="size-3" aria-hidden="true" />
                  {audioCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isUnfinishedPastActivity && onRescheduleRequest && (
                <button
                  type="button"
                  onClick={() => onRescheduleRequest(entry)}
                  className="inline-flex items-center gap-1 rounded border border-line bg-canvas px-2 py-1 text-[11px] font-medium text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer"
                >
                  <CalendarClock className="size-3" aria-hidden="true" />
                  Reschedule
                </button>
              )}
              {entry.archivedAt && onRestore && (
                <button
                  type="button"
                  onClick={() => onRestore(entry.id)}
                  className="inline-flex items-center gap-1 rounded border border-line bg-canvas px-2 py-1 text-[11px] font-medium text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Restore
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
