'use client';

import * as React from 'react';
import {
  Bell,
  Bookmark,
  BookOpen,
  Calendar,
  CheckSquare,
  Flag,
  ImagePlus,
  Mic,
  Square,
  Tag,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { validateAttachmentFile } from '@/features/timeline/schemas';
import { isoToLocalDateTimeInput, localDateTimeInputToIso } from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';
import type { EntryAttachmentItem, TimelineEntryType } from '@/types/domain';

const ENTRY_TYPE_CHOICES: Array<{
  type: TimelineEntryType;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'memory', label: 'Memory', Icon: Bookmark },
  { type: 'activity', label: 'Activity', Icon: CheckSquare },
  { type: 'event', label: 'Event', Icon: Calendar },
  { type: 'goal', label: 'Goal', Icon: Target },
  { type: 'milestone', label: 'Milestone', Icon: Flag },
  { type: 'reflection', label: 'Reflection', Icon: BookOpen },
];

type PendingAttachment = Omit<EntryAttachmentItem, 'entryId'>;

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read media file.'));
    reader.readAsDataURL(blob);
  });
}

function QuickCaptureModalContent({
  initialType,
  initialDateIso,
  onClose,
}: {
  initialType: TimelineEntryType;
  initialDateIso: string;
  onClose: () => void;
}) {
  const { createEntryAsync } = useWorkspace();

  const [entryType, setEntryType] = React.useState<TimelineEntryType>(initialType);
  const [isSaving, setIsSaving] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [startLocal, setStartLocal] = React.useState(() =>
    isoToLocalDateTimeInput(initialDateIso)
  );
  const [tagInput, setTagInput] = React.useState('');
  const [tags, setTags] = React.useState<string[]>([]);
  const [collection, setCollection] = React.useState('');
  const [addReminder, setAddReminder] = React.useState(false);
  const [reminderLocal, setReminderLocal] = React.useState(() =>
    isoToLocalDateTimeInput(initialDateIso)
  );
  const [attachments, setAttachments] = React.useState<PendingAttachment[]>([]);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const recordedChunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRecording) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRecording, onClose]);

  const stopRecordingTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.stream.getTracks().forEach((track) => track.stop());
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
  };

  const handleStartVoiceRecording = async () => {
    setErrorMessage(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      const startedAt = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const durationMs = Date.now() - startedAt;
        const fileName = `voice-note-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`;

        const check = validateAttachmentFile(
          { name: fileName, type: mimeType, size: blob.size },
          'audio'
        );
        if (!check.valid) {
          setErrorMessage(check.error);
          return;
        }

        const dataUrl = await readBlobAsDataUrl(blob);
        setAttachments((prev) => [
          ...prev,
          {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'audio',
            fileName,
            mimeType: mimeType.split(';')[0] ?? 'audio/webm',
            sizeBytes: blob.size,
            previewUrl: dataUrl,
            durationMs,
            createdAt: new Date().toISOString(),
          },
        ]);
      };

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMessage('Microphone access was denied or unavailable.');
      stopRecordingTracks();
    }
  };

  const handleStopVoiceRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    stopRecordingTracks();
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = event.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      const check = validateAttachmentFile(file, 'image');
      if (!check.valid) {
        setErrorMessage(check.error);
        continue;
      }

      try {
        const previewUrl = await readBlobAsDataUrl(file);
        setAttachments((prev) => [
          ...prev,
          {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'image',
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            previewUrl,
            durationMs: null,
            createdAt: new Date().toISOString(),
          },
        ]);
      } catch {
        setErrorMessage(`Could not read ${file.name}.`);
      }
    }

    event.target.value = '';
  };

  const handleAddTag = () => {
    const cleaned = tagInput.trim().toLowerCase().replace(/^#/, '');
    if (!cleaned) return;
    if (!tags.includes(cleaned) && tags.length < 12) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput('');
  };

  const handleSave = async (asDraft: boolean) => {
    setErrorMessage(null);

    const derivedTitle =
      title.trim() ||
      content.trim().split('\n')[0]?.slice(0, 120) ||
      (attachments.length > 0 ? attachments[0]?.fileName ?? '' : '');

    if (!derivedTitle) {
      setErrorMessage('Add a title, a quick note, or an attachment before saving.');
      return;
    }

    const startIso = startLocal ? localDateTimeInputToIso(startLocal) : new Date().toISOString();
    const reminderIso =
      addReminder && !asDraft && reminderLocal ? localDateTimeInputToIso(reminderLocal) : null;

    setIsSaving(true);
    try {
      await createEntryAsync({
        type: entryType,
        title: derivedTitle,
        content: content.trim(),
        startAt: startIso,
        isDraft: asDraft,
        collection: collection.trim() || null,
        tags,
        attachments,
        createLinkedReminderAt: reminderIso,
      });
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not save entry or upload media. Your input has been preserved.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-capture-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRecording) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-xl rounded-t-xl sm:rounded-xl border border-line-strong bg-surface-elevated overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 id="quick-capture-title" className="text-sm font-semibold text-ink">
              Quick Capture
            </h2>
            <span className="hidden sm:inline-block rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
              Ctrl K
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isRecording) onClose();
            }}
            aria-label="Close Quick Capture"
            className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

          <div role="radiogroup" aria-label="Entry type" className="flex flex-wrap gap-1.5">
            {ENTRY_TYPE_CHOICES.map(({ type, label, Icon }) => {
              const active = entryType === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setEntryType(type)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-accent bg-accent-soft text-accent-soft-foreground'
                      : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <Input
              aria-label="Entry title"
              placeholder={
                entryType === 'memory'
                  ? 'What happened? (short title or headline)'
                  : entryType === 'activity'
                    ? 'What do you plan to do?'
                    : entryType === 'event'
                      ? 'Event title'
                      : `Title for this ${entryType}`
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />

            <textarea
              aria-label="Details or note"
              rows={3}
              placeholder="Write a note, context, or memory details... (optional)"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted hover:border-line-strong resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="size-3.5" aria-hidden="true" />
              Add photo
            </Button>

            {!isRecording ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleStartVoiceRecording}
              >
                <Mic className="size-3.5" aria-hidden="true" />
                Record voice
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleStopVoiceRecording}
              >
                <Square className="size-3.5" aria-hidden="true" />
                Stop recording ({String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                {String(recordingSeconds % 60).padStart(2, '0')})
              </Button>
            )}

            <button
              type="button"
              onClick={() => setAddReminder((v) => !v)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors cursor-pointer',
                addReminder
                  ? 'border-accent bg-accent-soft text-accent-soft-foreground'
                  : 'border-line bg-canvas text-ink-secondary hover:bg-surface'
              )}
            >
              <Bell className="size-3.5" aria-hidden="true" />
              {addReminder ? 'Reminder attached' : 'Add reminder'}
            </button>
          </div>

          {attachments.length > 0 && (
            <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
              <p className="text-xs font-medium text-ink-secondary">
                Attachments ({attachments.length}) · Original files preserved
              </p>
              <div className="space-y-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-3 rounded-md border border-line bg-canvas p-2"
                  >
                    {att.kind === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={att.previewUrl}
                        alt={att.fileName}
                        className="h-12 w-12 rounded object-cover border border-line shrink-0"
                      />
                    ) : (
                      <audio controls src={att.previewUrl} className="h-8 max-w-[220px]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink">{att.fileName}</p>
                      <p className="font-mono text-[11px] text-ink-muted">
                        {(att.sizeBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                      }
                      aria-label={`Remove ${att.fileName}`}
                      className="rounded p-1 text-ink-muted hover:text-status-danger cursor-pointer"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="qc-start" className="text-xs text-ink-secondary">
                Date & time
              </Label>
              <Input
                id="qc-start"
                type="datetime-local"
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="qc-collection" className="text-xs text-ink-secondary">
                Collection (optional)
              </Label>
              <Input
                id="qc-collection"
                placeholder="e.g. Travel, Chapters, Health"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
              />
            </div>
          </div>

          {addReminder && (
            <div className="space-y-1 rounded-md border border-status-info-border bg-accent-soft/35 p-3">
              <Label htmlFor="qc-reminder-at" className="text-xs">
                Remind me at
              </Label>
              <Input
                id="qc-reminder-at"
                type="datetime-local"
                value={reminderLocal}
                onChange={(e) => setReminderLocal(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="qc-tags" className="text-xs text-ink-secondary">
              Tags (optional)
            </Label>
            <div className="flex gap-2">
              <Input
                id="qc-tags"
                placeholder="Add a tag and press Enter"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
              />
              <Button type="button" variant="outline" size="md" onClick={handleAddTag}>
                <Tag className="size-3.5" aria-hidden="true" />
                Add
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs text-ink-secondary"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`Remove tag ${tag}`}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isRecording || isSaving}
            onClick={() => void handleSave(true)}
          >
            {isSaving ? 'Saving…' : 'Save as draft'}
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRecording || isSaving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={isRecording || isSaving}
              onClick={() => void handleSave(false)}
            >
              {isSaving
                ? attachments.length > 0
                  ? 'Uploading & saving…'
                  : 'Saving…'
                : 'Save to timeline'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function QuickCaptureModal() {
  const {
    quickCaptureOpen,
    quickCaptureDefaultDateIso,
    quickCaptureDefaultType,
    closeQuickCapture,
  } = useWorkspace();

  if (!quickCaptureOpen) return null;

  const initialDateIso = quickCaptureDefaultDateIso ?? new Date().toISOString();
  return (
    <QuickCaptureModalContent
      key={`${quickCaptureDefaultType}-${quickCaptureDefaultDateIso ?? 'now'}`}
      initialType={quickCaptureDefaultType}
      initialDateIso={initialDateIso}
      onClose={closeQuickCapture}
    />
  );
}
