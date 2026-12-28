'use client';

import * as React from 'react';
import {
  Archive,
  FileText,
  Grid2x2,
  Image as ImageIcon,
  List,
  Lock,
  Mic,
  Plus,
  Search,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  formatShortDateInTimeZone,
  matchesVaultDateFilter,
  type VaultDateRangePreset,
} from '@/lib/dates/timeline-dates';
import { searchSupabaseTimelineEntries } from '@/lib/supabase/workspace-sync';
import { cn } from '@/lib/utilities/cn';

type MediaFilter = 'all' | 'photo' | 'audio' | 'written';
type LayoutMode = 'gallery' | 'list';

export function MemoryVaultView() {
  const { mode, state, openQuickCapture, openEntryDetail } = useWorkspace();
  const timeZone = state.profile.timezone;

  const [layoutMode, setLayoutMode] = React.useState<LayoutMode>('gallery');
  const [mediaFilter, setMediaFilter] = React.useState<MediaFilter>('all');
  const [collectionFilter, setCollectionFilter] = React.useState<string>('all');
  const [tagFilter, setTagFilter] = React.useState<string>('all');
  const [datePreset, setDatePreset] = React.useState<VaultDateRangePreset>('all');
  const [customStartDate, setCustomStartDate] = React.useState('');
  const [customEndDate, setCustomEndDate] = React.useState('');
  const [searchQuery, setSearchQuery] = React.useState('');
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
          setFtsState(ids ? { query: trimmed, ids: new Set(ids) } : null);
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

  // Vault surfaces memories, reflections, milestones, or any entry carrying photo/audio attachments
  const vaultEntries = React.useMemo(
    () =>
      state.entries
        .filter(
          (entry) =>
            !entry.archivedAt &&
            (entry.type === 'memory' ||
              entry.type === 'reflection' ||
              entry.type === 'milestone' ||
              entry.attachments.length > 0)
        )
        .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime()),
    [state.entries]
  );

  const availableCollections = React.useMemo(
    () =>
      Array.from(
        new Set(
          vaultEntries
            .map((e) => e.collection)
            .filter((c): c is string => Boolean(c && c.trim().length > 0))
        )
      ).sort(),
    [vaultEntries]
  );

  const availableTags = React.useMemo(
    () => Array.from(new Set(vaultEntries.flatMap((e) => e.tags))).sort(),
    [vaultEntries]
  );

  const filtered = React.useMemo(() => {
    const trimmed = searchQuery.trim();
    const q = trimmed.toLowerCase();
    const activeFtsIds =
      mode === 'supabase' && trimmed.length >= 2 && ftsState && ftsState.query === trimmed
        ? ftsState.ids
        : null;

    return vaultEntries.filter((entry) => {
      const hasPhoto = entry.attachments.some((a) => a.kind === 'image');
      const hasAudio = entry.attachments.some((a) => a.kind === 'audio');

      if (mediaFilter === 'photo' && !hasPhoto) return false;
      if (mediaFilter === 'audio' && !hasAudio) return false;
      if (mediaFilter === 'written' && (hasPhoto || hasAudio)) return false;

      if (collectionFilter !== 'all' && entry.collection !== collectionFilter) return false;
      if (tagFilter !== 'all' && !entry.tags.includes(tagFilter)) return false;
      if (
        !matchesVaultDateFilter(
          entry.startAt,
          timeZone,
          datePreset,
          datePreset === 'custom' ? customStartDate || null : null,
          datePreset === 'custom' ? customEndDate || null : null
        )
      ) {
        return false;
      }

      if (q) {
        if (activeFtsIds) {
          return activeFtsIds.has(entry.id);
        }
        const hay = [entry.title, entry.content, entry.collection ?? '', ...entry.tags]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    vaultEntries,
    mediaFilter,
    collectionFilter,
    tagFilter,
    datePreset,
    customStartDate,
    customEndDate,
    timeZone,
    searchQuery,
    ftsState,
    mode,
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Archive className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              01 — Memory Vault
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Private Memory Archive
          </h1>
          <p className="text-sm text-ink-secondary">
            Photographs, original voice recordings, and written memories organized by collections
            and tags.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setLayoutMode('gallery')}
              aria-pressed={layoutMode === 'gallery'}
              aria-label="Gallery view"
              className={cn(
                'rounded px-2.5 py-1.5 text-xs font-medium cursor-pointer',
                layoutMode === 'gallery'
                  ? 'bg-surface-elevated text-ink ring-1 ring-line'
                  : 'text-ink-muted hover:text-ink'
              )}
            >
              <Grid2x2 className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('list')}
              aria-pressed={layoutMode === 'list'}
              aria-label="List view"
              className={cn(
                'rounded px-2.5 py-1.5 text-xs font-medium cursor-pointer',
                layoutMode === 'list'
                  ? 'bg-surface-elevated text-ink ring-1 ring-line'
                  : 'text-ink-muted hover:text-ink'
              )}
            >
              <List className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => openQuickCapture({ defaultType: 'memory' })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Capture memory
          </Button>
        </div>
      </header>

      {/* Media kind tabs & filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center rounded-lg border border-line bg-surface p-1">
            {(
              [
                { value: 'all', label: 'All' },
                { value: 'photo', label: 'Photos' },
                { value: 'audio', label: 'Voice' },
                { value: 'written', label: 'Written' },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setMediaFilter(item.value)}
                className={cn(
                  'rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                  mediaFilter === item.value
                    ? 'bg-surface-elevated text-ink ring-1 ring-line'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Lock className="size-3.5" aria-hidden="true" />
            Private access · Original files preserved
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Search Memory Vault"
              placeholder="Search memories, collections, tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="sm:col-span-3">
            <Select
              aria-label="Filter by date range"
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as VaultDateRangePreset)}
            >
              <option value="all">All dates</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
              <option value="custom">Custom date range</option>
            </Select>
          </div>

          <div className="sm:col-span-3">
            <Select
              aria-label="Filter by collection"
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
            >
              <option value="all">All collections</option>
              {availableCollections.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </Select>
          </div>

          <div className="sm:col-span-2">
            <Select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
            >
              <option value="all">All tags</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {datePreset === 'custom' && (
          <div className="grid gap-2.5 sm:grid-cols-2 rounded-lg border border-line bg-surface p-3">
            <div className="space-y-1">
              <label htmlFor="vault-date-from" className="text-xs font-medium text-ink-secondary">
                From date
              </label>
              <Input
                id="vault-date-from"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="vault-date-to" className="text-xs font-medium text-ink-secondary">
                To date
              </label>
              <Input
                id="vault-date-to"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Vault Content */}
      {filtered.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface px-6 py-12 text-center space-y-3">
          <p className="text-base font-semibold text-ink">No matching memories in your vault</p>
          <p className="mx-auto max-w-md text-xs text-ink-secondary">
            Capture a written memory, upload a photograph, or record a voice note via Quick Capture
            — everything saved appears here and links back to its exact date on your timeline.
          </p>
          <div className="pt-1">
            <Button
              type="button"
              size="sm"
              onClick={() => openQuickCapture({ defaultType: 'memory' })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add to Memory Vault
            </Button>
          </div>
        </section>
      ) : layoutMode === 'gallery' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((entry) => {
            const coverPhoto = entry.attachments.find((a) => a.kind === 'image');
            const firstAudio = entry.attachments.find((a) => a.kind === 'audio');

            return (
              <article
                key={entry.id}
                className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface hover:border-line-strong transition-colors"
              >
                {coverPhoto ? (
                  <button
                    type="button"
                    onClick={() => openEntryDetail(entry.id)}
                    className="relative h-44 w-full overflow-hidden bg-canvas cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverPhoto.previewUrl}
                      alt={entry.title}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ) : firstAudio ? (
                  <div className="border-b border-line bg-canvas p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-accent">
                      <Mic className="size-4" aria-hidden="true" />
                      <span>Voice Memory</span>
                    </div>
                    <audio controls src={firstAudio.previewUrl} className="w-full h-9" />
                  </div>
                ) : (
                  <div className="border-b border-line bg-canvas/60 px-4 py-3 flex items-center justify-between text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="size-3.5" aria-hidden="true" />
                      Written {entry.type}
                    </span>
                    {entry.collection && <Badge variant="neutral">{entry.collection}</Badge>}
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => openEntryDetail(entry.id)}
                    className="space-y-1.5 text-left cursor-pointer"
                  >
                    <p className="font-mono text-[11px] text-ink-muted">
                      {formatShortDateInTimeZone(entry.startAt, timeZone)}
                    </p>
                    <h2 className="text-sm font-medium text-ink hover:text-accent transition-colors">
                      {entry.title}
                    </h2>
                    {entry.content && (
                      <p className="text-xs leading-relaxed text-ink-secondary line-clamp-3">
                        {entry.content}
                      </p>
                    )}
                  </button>

                  {entry.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {entry.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {filtered.map((entry) => {
            const hasPhoto = entry.attachments.some((a) => a.kind === 'image');
            const hasAudio = entry.attachments.some((a) => a.kind === 'audio');
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => openEntryDetail(entry.id)}
                  className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-surface-elevated transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-medium text-ink">{entry.title}</p>
                    <p className="font-mono text-[11px] text-ink-muted">
                      {formatShortDateInTimeZone(entry.startAt, timeZone)}
                      {entry.collection ? ` · ${entry.collection}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasPhoto && <ImageIcon className="size-4 text-ink-muted" aria-hidden="true" />}
                    {hasAudio && <Mic className="size-4 text-ink-muted" aria-hidden="true" />}
                    <Badge variant="neutral">{entry.type}</Badge>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
