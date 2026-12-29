'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers,
  Plus,
  Search,
} from 'lucide-react';
import { OneLineCaptureBar } from '@/components/capture/one-line-capture-bar';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { RescheduleDialog } from '@/components/timeline/reschedule-dialog';
import { TimelineEntryCard } from '@/components/timeline/timeline-entry-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  formatGroupDateHeading,
  getDateKeyInTimeZone,
  getDateKeyRangeForView,
  getTemporalHorizon,
  parseDateKeyToUtcNoon,
  shiftAnchorDateKey,
} from '@/lib/dates/timeline-dates';
import { searchSupabaseTimelineEntries } from '@/lib/supabase/workspace-sync';
import { cn } from '@/lib/utilities/cn';
import type {
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
  TimelineViewMode,
} from '@/types/domain';

type ExtendedViewMode = TimelineViewMode | 'all';

const VIEW_MODES: Array<{ value: ExtendedViewMode; label: string }> = [
  { value: 'all', label: 'Living Stream' },
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

export function LivingTimelineView() {
  const searchParams = useSearchParams();
  const {
    mode,
    state,
    openQuickCapture,
    openEntryDetail,
    toggleEntryComplete,
    rescheduleEntry,
    restoreEntry,
    loadOptInSampleData,
  } = useWorkspace();

  const timeZone = state.profile.timezone;
  const todayKey = getDateKeyInTimeZone(new Date(), timeZone);
  const initialDateParam = searchParams.get('date');
  const initialHasDate = Boolean(initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam));

  const [viewMode, setViewMode] = React.useState<ExtendedViewMode>(
    initialHasDate ? 'day' : 'all'
  );
  const [anchorDateKey, setAnchorDateKey] = React.useState<string>(
    initialHasDate && initialDateParam ? initialDateParam : todayKey
  );
  const [searchQuery, setSearchQuery] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<'all' | TimelineEntryType>('all');
  const [statusFilter, setStatusFilter] = React.useState<'all' | TimelineEntryStatus>('all');
  const [showArchived, setShowArchived] = React.useState(false);
  const [draftsOnly, setDraftsOnly] = React.useState(false);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<TimelineEntryItem | null>(null);
  const [ftsState, setFtsState] = React.useState<{
    query: string;
    ids: Set<string>;
  } | null>(null);

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (mode !== 'supabase' || trimmed.length < 2) {
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void searchSupabaseTimelineEntries(trimmed)
        .then((ids) => {
          if (!active) return;
          if (ids) {
            setFtsState({ query: trimmed, ids: new Set(ids) });
          } else {
            setFtsState(null);
          }
        })
        .catch(() => {
          if (active) setFtsState(null);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, searchQuery]);

  const rangeInfo =
    viewMode === 'all'
      ? { startKey: '0000-01-01', endKey: '9999-12-31', label: 'Past · Present · Future' }
      : getDateKeyRangeForView(anchorDateKey, viewMode);

  const filteredEntries = React.useMemo(() => {
    const trimmed = searchQuery.trim();
    const query = trimmed.toLowerCase();
    const activeFtsIds =
      mode === 'supabase' && trimmed.length >= 2 && ftsState && ftsState.query === trimmed
        ? ftsState.ids
        : null;

    return state.entries
      .filter((entry) => {
        if (!showArchived && entry.archivedAt) return false;
        if (draftsOnly && !entry.isDraft) return false;
        if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
        if (statusFilter !== 'all' && entry.status !== statusFilter) return false;

        const entryDateKey = getDateKeyInTimeZone(new Date(entry.startAt), timeZone);
        if (entryDateKey < rangeInfo.startKey || entryDateKey > rangeInfo.endKey) {
          return false;
        }

        if (query) {
          if (activeFtsIds) {
            return activeFtsIds.has(entry.id);
          }
          const haystack = [
            entry.title,
            entry.content,
            entry.collection ?? '',
            ...entry.tags,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());
  }, [
    state.entries,
    showArchived,
    draftsOnly,
    typeFilter,
    statusFilter,
    rangeInfo.startKey,
    rangeInfo.endKey,
    searchQuery,
    ftsState,
    mode,
    timeZone,
  ]);

  const groupedByDate = React.useMemo(() => {
    const groups = new Map<string, TimelineEntryItem[]>();
    for (const entry of filteredEntries) {
      const dateKey = getDateKeyInTimeZone(new Date(entry.startAt), timeZone);
      const list = groups.get(dateKey) ?? [];
      list.push(entry);
      groups.set(dateKey, list);
    }

    // Order dates newest-to-oldest (Future at top -> Today -> Past below), entries chronological within day
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, items]) => ({
        dateKey,
        horizon: getTemporalHorizon(dateKey, todayKey),
        heading: formatGroupDateHeading(dateKey, todayKey),
        items: [...items].sort(
          (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
        ),
      }));
  }, [filteredEntries, timeZone, todayKey]);

  const horizonCounts = React.useMemo(() => {
    let past = 0;
    let present = 0;
    let future = 0;
    for (const entry of filteredEntries) {
      const h = getTemporalHorizon(getDateKeyInTimeZone(new Date(entry.startAt), timeZone), todayKey);
      if (h === 'past') past += 1;
      else if (h === 'present') present += 1;
      else future += 1;
    }
    return { past, present, future };
  }, [filteredEntries, timeZone, todayKey]);

  const handleJumpToday = () => {
    setAnchorDateKey(todayKey);
    const el = document.getElementById(`timeline-day-${todayKey}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Clock3 className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              01 — Living Timeline
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Your chronological life record
          </h1>
          <p className="text-sm text-ink-secondary">
            Past memories, present activities, and future plans anchored on one continuous spine.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleJumpToday}>
            Jump to today
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              openQuickCapture({
                defaultDateIso:
                  viewMode === 'day' ? parseDateKeyToUtcNoon(anchorDateKey).toISOString() : undefined,
              })
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            New entry
          </Button>
        </div>
      </header>

      {/* Zero-style One-Line Intelligent Capture Bar */}
      <OneLineCaptureBar />

      {/* View Mode & Date Range Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Timeline granularity"
          className="inline-flex flex-wrap items-center rounded-lg border border-line bg-surface p-1"
        >
          {VIEW_MODES.map((item) => {
            const active = viewMode === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(item.value)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-elevated text-ink ring-1 ring-line'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          {viewMode !== 'all' && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Previous ${viewMode}`}
                onClick={() => setAnchorDateKey((k) => shiftAnchorDateKey(k, viewMode, -1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <span className="min-w-[160px] text-center text-sm font-medium text-ink">
                {rangeInfo.label}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Next ${viewMode}`}
                onClick={() => setAnchorDateKey((k) => shiftAnchorDateKey(k, viewMode, 1))}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}

          {viewMode === 'all' && (
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <Badge variant="neutral">Future: {horizonCounts.future}</Badge>
              <Badge variant="accent">Today: {horizonCounts.present}</Badge>
              <Badge variant="neutral">Past: {horizonCounts.past}</Badge>
            </div>
          )}
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="grid gap-2.5 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            aria-label="Search timeline entries"
            placeholder="Search titles, notes, #tags, collections..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="sm:col-span-3">
          <Select
            aria-label="Filter by entry type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TimelineEntryType)}
          >
            <option value="all">All entry types</option>
            <option value="memory">Memories</option>
            <option value="activity">Activities</option>
            <option value="event">Events</option>
            <option value="goal">Goals</option>
            <option value="reflection">Reflections</option>
            <option value="milestone">Milestones</option>
          </Select>
        </div>

        <div className="sm:col-span-2">
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TimelineEntryStatus)}
          >
            <option value="all">All statuses</option>
            <option value="planned">Planned</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="skipped">Skipped</option>
            <option value="archived">Archived</option>
          </Select>
        </div>

        <div className="flex items-center gap-1.5 sm:col-span-2">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-pressed={showArchived}
            className={cn(
              'flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer',
              showArchived
                ? 'border-accent bg-accent-soft text-accent-soft-foreground'
                : 'border-line bg-surface text-ink-secondary hover:text-ink'
            )}
            title="Toggle archived entries"
          >
            <Archive className="size-3.5" aria-hidden="true" />
            <span>Archived</span>
          </button>
          <button
            type="button"
            onClick={() => setDraftsOnly((v) => !v)}
            aria-pressed={draftsOnly}
            className={cn(
              'flex h-10 items-center justify-center rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer',
              draftsOnly
                ? 'border-accent bg-accent-soft text-accent-soft-foreground'
                : 'border-line bg-surface text-ink-secondary hover:text-ink'
            )}
          >
            Drafts
          </button>
        </div>
      </div>

      {/* Timeline Content */}
      {groupedByDate.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface px-6 py-12 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-canvas text-accent">
            <Clock3 className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">
              {state.entries.length === 0
                ? 'Your timeline has no entries yet'
                : 'No entries match this view or filter'}
            </h2>
            <p className="mx-auto max-w-md text-sm text-ink-secondary">
              {state.entries.length === 0
                ? 'Capture a memory from the past, plan an activity for today, or record a future goal. Every entry stays anchored to its true date.'
                : 'Try switching to Living Stream, jumping to today, or clearing your search filters.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button type="button" size="sm" onClick={() => openQuickCapture()}>
              <Plus className="size-4" aria-hidden="true" />
              Capture first entry
            </Button>
            {state.entries.length === 0 && mode === 'local-preview' && (
              <Button type="button" variant="outline" size="sm" onClick={loadOptInSampleData}>
                <Layers className="size-3.5" aria-hidden="true" />
                Load sample timeline to explore
              </Button>
            )}
            {state.entries.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode('all');
                  setSearchQuery('');
                  setTypeFilter('all');
                  setStatusFilter('all');
                  setDraftsOnly(false);
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        </section>
      ) : (
        <div className="relative ml-2 sm:ml-3 space-y-8 border-l border-timeline-rail pl-5 sm:pl-7">
          {groupedByDate.map((group) => (
            <section
              key={group.dateKey}
              id={`timeline-day-${group.dateKey}`}
              aria-labelledby={`heading-${group.dateKey}`}
              className="relative space-y-3"
            >
              {/* Chronological rail node */}
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -left-[25px] sm:-left-[33px] top-1.5 h-3 w-3 rounded-full ring-4 ring-canvas',
                  group.horizon === 'present' && 'bg-timeline-present',
                  group.horizon === 'past' && 'bg-timeline-past',
                  group.horizon === 'future' && 'border-2 border-timeline-future bg-canvas'
                )}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2
                    id={`heading-${group.dateKey}`}
                    className={cn(
                      'text-sm font-semibold tracking-tight',
                      group.horizon === 'present' ? 'text-accent' : 'text-ink'
                    )}
                  >
                    {group.heading}
                  </h2>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    {group.horizon}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openQuickCapture({
                      defaultDateIso: parseDateKeyToUtcNoon(group.dateKey).toISOString(),
                    })
                  }
                  className="text-xs text-ink-muted hover:text-accent transition-colors cursor-pointer"
                >
                  + Add on this day
                </button>
              </div>

              <div className="space-y-2.5">
                {group.items.map((entry) => (
                  <TimelineEntryCard
                    key={entry.id}
                    entry={entry}
                    timeZone={timeZone}
                    horizon={group.horizon}
                    onOpen={openEntryDetail}
                    onToggleComplete={toggleEntryComplete}
                    onRescheduleRequest={(target) => setRescheduleTarget(target)}
                    onRestore={restoreEntry}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <RescheduleDialog
        entry={rescheduleTarget}
        timeZone={timeZone}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={(entryId, newStartIso) => rescheduleEntry(entryId, newStartIso)}
      />
    </div>
  );
}
