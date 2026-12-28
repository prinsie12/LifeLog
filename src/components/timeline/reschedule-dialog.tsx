'use client';

import * as React from 'react';
import { CalendarClock, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  formatShortDateInTimeZone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from '@/lib/dates/timeline-dates';
import type { TimelineEntryItem } from '@/types/domain';

interface RescheduleDialogProps {
  entry: TimelineEntryItem | null;
  timeZone: string;
  onClose: () => void;
  onConfirm: (entryId: string, newStartIso: string) => void;
}

function defaultTomorrowLocalInput(): string {
  const tomorrowMorning = new Date();
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
  tomorrowMorning.setHours(9, 0, 0, 0);
  return isoToLocalDateTimeInput(tomorrowMorning.toISOString());
}

function RescheduleDialogContent({
  entry,
  timeZone,
  onClose,
  onConfirm,
}: {
  entry: TimelineEntryItem;
  timeZone: string;
  onClose: () => void;
  onConfirm: (entryId: string, newStartIso: string) => void;
}) {
  const [dateTimeLocal, setDateTimeLocal] = React.useState(defaultTomorrowLocalInput);

  const setQuickOffset = (daysFromNow: number, hour: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    d.setHours(hour, 0, 0, 0);
    setDateTimeLocal(isoToLocalDateTimeInput(d.toISOString()));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reschedule-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-line-strong bg-surface-elevated overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarClock className="size-4 text-accent" aria-hidden="true" />
            <h2 id="reschedule-dialog-title" className="text-sm font-semibold text-ink">
              Reschedule activity
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reschedule dialog"
            className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="rounded-md border border-line bg-surface p-3 space-y-0.5">
            <p className="text-sm font-medium text-ink">{entry.title}</p>
            <p className="text-xs text-ink-muted">
              Originally scheduled: {formatShortDateInTimeZone(entry.startAt, timeZone)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setQuickOffset(0, 18)}>
              Later today
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setQuickOffset(1, 9)}>
              Tomorrow 9:00 AM
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setQuickOffset(7, 9)}>
              Next week
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reschedule-datetime">New date & time</Label>
            <Input
              id="reschedule-datetime"
              type="datetime-local"
              value={dateTimeLocal}
              onChange={(e) => setDateTimeLocal(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Keep original date
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onConfirm(entry.id, localDateTimeInputToIso(dateTimeLocal));
              onClose();
            }}
          >
            Confirm reschedule
          </Button>
        </div>
      </div>
    </div>
  );
}

export function RescheduleDialog({
  entry,
  timeZone,
  onClose,
  onConfirm,
}: RescheduleDialogProps) {
  if (!entry) return null;
  return (
    <RescheduleDialogContent
      key={entry.id}
      entry={entry}
      timeZone={timeZone}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
