'use client';

import * as React from 'react';
import {
  Archive,
  Bell,
  CalendarClock,
  Check,
  Edit3,
  ImagePlus,
  Link2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { ENTRY_STATUS_META, ENTRY_TYPE_META } from '@/components/timeline/entry-meta';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { validateAttachmentFile } from '@/features/timeline/schemas';
import {
  formatShortDateInTimeZone,
  formatTimeInTimeZone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from '@/lib/dates/timeline-dates';
import type {
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
} from '@/types/domain';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
}

function EntryDetailDrawerContent({
  entry,
  onClose,
}: {
  entry: TimelineEntryItem;
  onClose: () => void;
}) {
  const {
    mode,
    state,
    openEntryDetail,
    updateEntry,
    publishDraftEntry,
    toggleEntryComplete,
    rescheduleEntry,
    archiveEntry,
    restoreEntry,
    deleteEntry,
    addAttachmentToEntry,
    removeAttachmentFromEntry,
    createReminder,
  } = useWorkspace();

  const [serverRelated, setServerRelated] = React.useState<
    Array<{
      entryId: string;
      title: string;
      type: string;
      startAt: string;
      explanation: string;
      signals: string[];
    }>
  >([]);
  const [dismissedRelatedIds, setDismissedRelatedIds] = React.useState<string[]>([]);
  const [loadingRelated, setLoadingRelated] = React.useState(() => mode === 'supabase');

  React.useEffect(() => {
    if (mode !== 'supabase') return;
    let active = true;
    fetch(`/api/ai/related-memories?entryId=${encodeURIComponent(entry.id)}&limit=5`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            related?: Array<{
              entryId: string;
              title: string;
              type: string;
              startAt: string;
              explanation: string;
              signals: string[];
            }>;
          } | null
        ) => {
          if (!active || !payload?.related) return;
          setServerRelated(payload.related);
        }
      )
      .catch(() => {
        if (active) setServerRelated([]);
      })
      .finally(() => {
        if (active) setLoadingRelated(false);
      });
    return () => {
      active = false;
    };
  }, [entry.id, mode]);

  const handleDismissRelated = async (targetEntryId: string) => {
    setDismissedRelatedIds((prev) => [...prev, targetEntryId]);
    setServerRelated((prev) => prev.filter((item) => item.entryId !== targetEntryId));
    if (mode === 'supabase') {
      try {
        await fetch('/api/ai/related-memories/dismiss', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceEntryId: entry.id,
            targetEntryId,
          }),
        });
      } catch {
        // Keep dismissed in current view gracefully
      }
    }
  };

  const [isEditing, setIsEditing] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [showAddReminder, setShowAddReminder] = React.useState(false);
  const [reminderAtLocal, setReminderAtLocal] = React.useState(() =>
    isoToLocalDateTimeInput(entry.startAt)
  );
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [editTitle, setEditTitle] = React.useState(entry.title);
  const [editContent, setEditContent] = React.useState(entry.content);
  const [editType, setEditType] = React.useState<TimelineEntryType>(entry.type);
  const [editStatus, setEditStatus] = React.useState<TimelineEntryStatus>(entry.status);
  const [editStartLocal, setEditStartLocal] = React.useState(() =>
    isoToLocalDateTimeInput(entry.startAt)
  );
  const [editTags, setEditTags] = React.useState(entry.tags.join(', '));
  const [editCollection, setEditCollection] = React.useState(entry.collection ?? '');

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const typeMeta = ENTRY_TYPE_META[entry.type];
  const statusMeta = ENTRY_STATUS_META[entry.status];
  const TypeIcon = typeMeta.Icon;

  const linkedReminders = state.reminders.filter((rem) => rem.entryId === entry.id);

  const localRelatedFallback = state.entries
    .filter((other) => {
      if (other.id === entry.id || other.archivedAt || dismissedRelatedIds.includes(other.id)) {
        return false;
      }
      const sharesTag = other.tags.some((t) => entry.tags.includes(t));
      const sharesCollection = Boolean(entry.collection && other.collection === entry.collection);
      return sharesTag || sharesCollection;
    })
    .slice(0, 4)
    .map((other) => ({
      entryId: other.id,
      title: other.title,
      type: other.type,
      startAt: other.startAt,
      explanation: 'Shares tags or collection with this record.',
      signals: ['shared_tags'],
    }));

  const relatedEntries = (
    mode === 'supabase' && serverRelated.length > 0 ? serverRelated : localRelatedFallback
  ).filter((item) => !dismissedRelatedIds.includes(item.entryId));

  const startEditing = () => {
    setEditTitle(entry.title);
    setEditContent(entry.content);
    setEditType(entry.type);
    setEditStatus(entry.status);
    setEditStartLocal(isoToLocalDateTimeInput(entry.startAt));
    setEditTags(entry.tags.join(', '));
    setEditCollection(entry.collection ?? '');
    setIsEditing(true);
  };

  const handleSaveEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editTitle.trim()) return;
    updateEntry(entry.id, {
      title: editTitle.trim(),
      content: editContent.trim(),
      type: editType,
      status: editStatus,
      startAt: localDateTimeInputToIso(editStartLocal),
      collection: editCollection.trim() || null,
      tags: editTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setIsEditing(false);
  };

  const handleAttachPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    const check = validateAttachmentFile(file, 'image');
    if (!check.valid) {
      setUploadError(check.error);
      return;
    }
    const previewUrl = await readFileAsDataUrl(file);
    addAttachmentToEntry(entry.id, {
      id: `att-${Date.now()}`,
      kind: 'image',
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      previewUrl,
      durationMs: null,
      createdAt: new Date().toISOString(),
    });
    event.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-detail-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-line-strong bg-surface-elevated">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2">
            <TypeIcon className="size-4 text-accent" aria-hidden="true" />
            <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              {typeMeta.label}
            </span>
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
          </div>
          <div className="flex items-center gap-1">
            {!isEditing && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={startEditing}
              >
                <Edit3 className="size-3.5" aria-hidden="true" />
                Edit
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close entry detail"
              className="rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {uploadError && <Alert variant="error">{uploadError}</Alert>}

          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-title" required>
                  Title
                </Label>
                <Input
                  id="edit-title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-type">Type</Label>
                  <Select
                    id="edit-type"
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as TimelineEntryType)}
                  >
                    <option value="memory">Memory</option>
                    <option value="activity">Activity</option>
                    <option value="event">Event</option>
                    <option value="goal">Goal</option>
                    <option value="reflection">Reflection</option>
                    <option value="milestone">Milestone</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-status">Status</Label>
                  <Select
                    id="edit-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as TimelineEntryStatus)}
                  >
                    <option value="planned">Planned</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                    <option value="skipped">Skipped</option>
                    <option value="archived">Archived</option>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-start">Scheduled / Occurred at</Label>
                  <Input
                    id="edit-start"
                    type="datetime-local"
                    value={editStartLocal}
                    onChange={(e) => setEditStartLocal(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-collection">Collection</Label>
                  <Input
                    id="edit-collection"
                    value={editCollection}
                    onChange={(e) => setEditCollection(e.target.value)}
                    placeholder="Optional collection"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-content">Description</Label>
                <textarea
                  id="edit-content"
                  rows={5}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink hover:border-line-strong"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-tags">Tags (comma separated)</Label>
                <Input
                  id="edit-tags"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="health, travel, milestone"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Save changes
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="space-y-2">
                <p className="font-mono text-xs text-ink-muted">
                  {formatShortDateInTimeZone(entry.startAt, state.profile.timezone)} ·{' '}
                  {entry.isAllDay
                    ? 'All day'
                    : formatTimeInTimeZone(entry.startAt, state.profile.timezone)}
                </p>
                <h2
                  id="entry-detail-title"
                  className="text-xl font-semibold tracking-tight text-ink"
                >
                  {entry.title}
                </h2>
                {entry.content ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                    {entry.content}
                  </p>
                ) : (
                  <p className="text-sm italic text-ink-muted">No additional notes recorded.</p>
                )}
              </div>

              {(entry.tags.length > 0 || entry.collection) && (
                <div className="flex flex-wrap items-center gap-2">
                  {entry.collection && (
                    <Badge variant="accent">Collection: {entry.collection}</Badge>
                  )}
                  {entry.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-xs text-ink-secondary"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-y border-line py-3">
                {entry.isDraft && !entry.archivedAt && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => publishDraftEntry(entry.id)}
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    Publish draft
                  </Button>
                )}

                {entry.type === 'activity' && !entry.archivedAt && (
                  <Button
                    type="button"
                    variant={entry.status === 'completed' ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => toggleEntryComplete(entry.id)}
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    {entry.status === 'completed' ? 'Completed' : 'Mark complete'}
                  </Button>
                )}

                {!entry.archivedAt && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const nextDay = new Date();
                      nextDay.setDate(nextDay.getDate() + 1);
                      nextDay.setHours(9, 0, 0, 0);
                      rescheduleEntry(entry.id, nextDay.toISOString());
                    }}
                  >
                    <CalendarClock className="size-3.5" aria-hidden="true" />
                    Move to tomorrow 9 AM
                  </Button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleAttachPhoto}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="size-3.5" aria-hidden="true" />
                  Attach photo
                </Button>
              </div>

              {entry.attachments.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Attachments ({entry.attachments.length})
                  </h3>
                  <div className="space-y-3">
                    {entry.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="overflow-hidden rounded-lg border border-line bg-surface"
                      >
                        {att.kind === 'image' ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={att.previewUrl}
                            alt={att.fileName}
                            className="max-h-72 w-full object-contain bg-canvas"
                          />
                        ) : (
                          <div className="p-3">
                            <audio controls src={att.previewUrl} className="w-full" />
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-ink-muted">
                          <span className="truncate">{att.fileName}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono">{(att.sizeBytes / 1024).toFixed(1)} KB</span>
                            <button
                              type="button"
                              aria-label={`Remove attachment ${att.fileName}`}
                              onClick={() => removeAttachmentFromEntry(entry.id, att.id)}
                              className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-status-danger cursor-pointer"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Linked Reminders ({linkedReminders.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddReminder((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
                  >
                    <Bell className="size-3" aria-hidden="true" />
                    Add reminder
                  </button>
                </div>

                {showAddReminder && (
                  <div className="rounded-lg border border-line bg-surface p-3 space-y-2.5">
                    <Label htmlFor="drawer-reminder-at" className="text-xs">
                      Schedule reminder for this entry
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="drawer-reminder-at"
                        type="datetime-local"
                        value={reminderAtLocal}
                        onChange={(e) => setReminderAtLocal(e.target.value)}
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          createReminder({
                            title: entry.title,
                            description: entry.content.slice(0, 200),
                            scheduledAt: localDateTimeInputToIso(reminderAtLocal),
                            recurrence: 'none',
                            entryId: entry.id,
                          });
                          setShowAddReminder(false);
                        }}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                )}

                {linkedReminders.length > 0 ? (
                  <ul className="space-y-2">
                    {linkedReminders.map((rem) => (
                      <li
                        key={rem.id}
                        className="flex items-center justify-between rounded-md border border-line bg-surface px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-ink">{rem.title}</p>
                          <p className="font-mono text-[11px] text-ink-muted">
                            {formatShortDateInTimeZone(rem.scheduledAt, state.profile.timezone)} ·{' '}
                            {formatTimeInTimeZone(rem.scheduledAt, state.profile.timezone)}
                          </p>
                        </div>
                        <Badge variant="neutral">{rem.status}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-ink-muted">No reminders linked to this entry yet.</p>
                )}
              </section>

              {(relatedEntries.length > 0 || loadingRelated) && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      <Link2 className="size-3.5" aria-hidden="true" />
                      Related Memories
                    </h3>
                    {loadingRelated && (
                      <span className="font-mono text-[10px] uppercase text-ink-muted">
                        Discovering…
                      </span>
                    )}
                  </div>
                  <ul className="space-y-2">
                    {relatedEntries.map((rel) => {
                      const relTypeLabel =
                        rel.type in ENTRY_TYPE_META
                          ? ENTRY_TYPE_META[rel.type as TimelineEntryType].label
                          : rel.type;
                      return (
                        <li
                          key={rel.entryId}
                          className="flex items-start justify-between gap-2 rounded-md border border-line bg-surface px-3 py-2.5 hover:border-line-strong transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => openEntryDetail(rel.entryId)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <p className="text-xs font-medium text-ink">{rel.title}</p>
                            <p className="font-mono text-[11px] text-ink-muted">
                              {formatShortDateInTimeZone(rel.startAt, state.profile.timezone)} ·{' '}
                              {relTypeLabel}
                            </p>
                            <p className="mt-1 text-[11px] text-ink-secondary">{rel.explanation}</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDismissRelated(rel.entryId)}
                            aria-label={`Dismiss related memory ${rel.title}`}
                            title="Dismiss suggestion"
                            className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                          >
                            <X className="size-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        <div className="border-t border-line bg-surface px-5 py-3">
          {confirmDelete ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-status-danger">
                Permanently delete this entry?
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => deleteEntry(entry.id)}
                >
                  Confirm delete
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              {entry.archivedAt ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => restoreEntry(entry.id)}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Restore entry
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => archiveEntry(entry.id)}
                >
                  <Archive className="size-3.5" aria-hidden="true" />
                  Archive
                </Button>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-status-danger hover:text-status-danger"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Delete
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function EntryDetailDrawer() {
  const { state, selectedEntryId, closeEntryDetail } = useWorkspace();
  const entry = state.entries.find((item) => item.id === selectedEntryId) ?? null;

  if (!entry) return null;
  return (
    <EntryDetailDrawerContent
      key={entry.id}
      entry={entry}
      onClose={closeEntryDetail}
    />
  );
}
