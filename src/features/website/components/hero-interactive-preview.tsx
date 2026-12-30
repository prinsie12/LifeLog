'use client';

import * as React from 'react';
import {
  Archive,
  Bell,
  CalendarClock,
  Camera,
  Check,
  Clock3,
  FileText,
  History,
  Lock,
  Mic,
  Play,
  Plus,
  Square,
  Volume2,
} from 'lucide-react';
import {
  startRepeatingWebPulseAlertSound,
  stopWebPulseAlertSound,
  type PulseAlertSoundId,
} from '@/lib/pulse/alert-sounds';
import { cn } from '@/lib/utilities/cn';

type PreviewTabId = 'timeline' | 'capture' | 'pulse' | 'vault';

const PREVIEW_TABS: ReadonlyArray<{
  id: PreviewTabId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'timeline', label: 'Living Timeline', Icon: Clock3 },
  { id: 'capture', label: 'Quick Capture', Icon: Plus },
  { id: 'pulse', label: 'LIFE PULSE 2.0', Icon: Bell },
  { id: 'vault', label: 'Memory Vault', Icon: Archive },
];

const PIXEL_FRAMES: readonly string[][] = [
  [
    '.....1.....',
    '....111....',
    '...11111...',
    '...11111...',
    '..1111111..',
    '..1111111..',
    '.111111111.',
    '.111111111.',
    '...........',
    '....111....',
    '.....1.....',
  ],
  [
    '....1......',
    '1..111.....',
    '1.11111....',
    '..11111...1',
    '.1111111..1',
    '.1111111...',
    '111111111..',
    '.11111111..',
    '...........',
    '...111.....',
    '....1......',
  ],
  [
    '1....1....1',
    '....111....',
    '...11111...',
    '1..11111..1',
    '..1111111..',
    '..1111111..',
    '.111111111.',
    '11111111111',
    '...........',
    '....111....',
    '1....1....1',
  ],
  [
    '......1....',
    '.....111..1',
    '....11111.1',
    '1...11111..',
    '1..1111111.',
    '...1111111.',
    '..111111111',
    '..11111111.',
    '...........',
    '.....111...',
    '......1....',
  ],
];

const TIMELINE_SAMPLE: Record<
  'Day' | 'Week' | 'Month' | 'Year',
  Array<{
    horizon: 'PAST' | 'TODAY' | 'UPCOMING';
    time: string;
    type: string;
    title: string;
    detail: string;
    status: string;
  }>
> = {
  Day: [
    {
      horizon: 'PAST',
      time: '07:30',
      type: 'Memory',
      title: 'Morning run along the seawall',
      detail: 'Cool air, 5 km loop completed before sunrise. Attached 1 photo.',
      status: 'Completed',
    },
    {
      horizon: 'TODAY',
      time: '14:00',
      type: 'Activity',
      title: 'Finalize Q1 design review notes',
      detail: 'Original date preserved—explicitly reschedule if unfinished.',
      status: 'In progress',
    },
    {
      horizon: 'UPCOMING',
      time: '19:00',
      type: 'Event',
      title: 'Family dinner & annual planning',
      detail: 'LIFE PULSE reminder set for 18:15 (Crisp Bell · 2×).',
      status: 'Planned',
    },
  ],
  Week: [
    {
      horizon: 'PAST',
      time: 'Mon · 09:00',
      type: 'Milestone',
      title: 'Shipped personal archive backup',
      detail: 'Linked to Goal: Digital Resilience 2026.',
      status: 'Completed',
    },
    {
      horizon: 'TODAY',
      time: 'Wed · 14:00',
      type: 'Reflection',
      title: 'Mid-week clarity check-in',
      detail: 'Persisted to both Timeline and Daily Reflections.',
      status: 'Completed',
    },
    {
      horizon: 'UPCOMING',
      time: 'Fri · 10:00',
      type: 'Activity',
      title: 'Renew passport & travel documents',
      detail: 'LIFE PULSE cloud reminder scheduled via pg_cron.',
      status: 'Planned',
    },
  ],
  Month: [
    {
      horizon: 'PAST',
      time: 'Dec 04',
      type: 'Memory',
      title: 'Weekend coastal road trip',
      detail: '4 photos + 1 voice memo stored privately in Memory Vault.',
      status: 'Completed',
    },
    {
      horizon: 'TODAY',
      time: 'Dec 30',
      type: 'Goal',
      title: 'Close out year-end personal review',
      detail: 'Deterministic insights grounded strictly in your real records.',
      status: 'In progress',
    },
    {
      horizon: 'UPCOMING',
      time: 'Jan 03',
      type: 'Milestone',
      title: 'Launch personal reading challenge',
      detail: 'Monthly recurring reflection reminder scheduled.',
      status: 'Planned',
    },
  ],
  Year: [
    {
      horizon: 'PAST',
      time: '2024 · Dec 30',
      type: 'On This Day',
      title: 'Moved into the new studio workspace',
      detail: 'Resurfaced automatically from exact calendar-date match.',
      status: 'Archived memory',
    },
    {
      horizon: 'PAST',
      time: '2025 · Dec 30',
      type: 'Reflection',
      title: 'Lessons learned from building in public',
      detail: 'Referenced by Weekly Summary with direct entry citation.',
      status: 'Completed',
    },
    {
      horizon: 'UPCOMING',
      time: '2027 · Q1',
      type: 'Goal',
      title: 'Complete marathon training block',
      detail: '4 linked milestones on the Living Timeline.',
      status: 'Planned',
    },
  ],
};

const CAPTURE_PRESETS = [
  {
    id: 'reminder',
    mode: 'Voice / Natural Language',
    input: 'Tomorrow 9:00 AM remind me to review my project proposal',
    detectedType: 'Scheduled Reminder',
    detectedDate: 'Tomorrow · 09:00 (Local Timezone)',
    tags: ['#proposal', '#work'],
    note: 'Deterministic parser resolves date first; AI remains optional & approval-gated.',
  },
  {
    id: 'memory',
    mode: 'Text + Photo',
    input: 'Evening coffee with old college friends after two years #friends #gratitude',
    detectedType: 'Memory Entry',
    detectedDate: 'Today · Private Vault Attachment Ready',
    tags: ['#friends', '#gratitude'],
    note: 'Original media saved to private Supabase Storage with short-lived signed URLs.',
  },
  {
    id: 'voice',
    mode: 'Voice Recording',
    input: 'Original audio preserved (00:42 · audio/webm) — transcription strictly opt-in',
    detectedType: 'Voice Memory',
    detectedDate: 'Today · Audio File Preserved',
    tags: ['#voice-note', '#ideas'],
    note: 'Voice clips save as real audio files even without transcription consent enabled.',
  },
] as const;

const PREVIEW_SOUNDS: ReadonlyArray<{ id: PulseAlertSoundId; label: string }> = [
  { id: 'pixel_ping', label: 'Pixel Ping' },
  { id: 'crisp_bell', label: 'Crisp Bell' },
  { id: 'gentle_chime', label: 'Gentle Chime' },
];

export function HeroInteractivePreview() {
  const [activeTab, setActiveTab] = React.useState<PreviewTabId>('timeline');
  const [timelineRange, setTimelineRange] = React.useState<'Day' | 'Week' | 'Month' | 'Year'>(
    'Day'
  );
  const [capturePresetIndex, setCapturePresetIndex] = React.useState(0);
  const [pixelFrame, setPixelFrame] = React.useState(0);
  const [selectedSound, setSelectedSound] = React.useState<PulseAlertSoundId>('pixel_ping');
  const [isPlayingSound, setIsPlayingSound] = React.useState(false);

  const handleSelectTab = (id: PreviewTabId) => {
    if (id !== 'pulse') {
      stopWebPulseAlertSound();
      setIsPlayingSound(false);
    }
    setActiveTab(id);
  };

  React.useEffect(() => {
    if (activeTab !== 'pulse') {
      return;
    }
    const interval = window.setInterval(() => {
      setPixelFrame((prev) => (prev + 1) % PIXEL_FRAMES.length);
    }, 220);
    return () => {
      window.clearInterval(interval);
      stopWebPulseAlertSound();
    };
  }, [activeTab]);

  const handleToggleSoundPreview = () => {
    if (isPlayingSound) {
      stopWebPulseAlertSound();
      setIsPlayingSound(false);
      return;
    }
    setIsPlayingSound(true);
    startRepeatingWebPulseAlertSound({
      soundId: selectedSound,
      repeatCount: 2,
      maxDurationSeconds: 6,
      onFinish: () => setIsPlayingSound(false),
    });
  };

  const activeCapture = CAPTURE_PRESETS[capturePresetIndex]!;
  const pixelGrid = PIXEL_FRAMES[pixelFrame]!;

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-line-strong bg-surface/92 backdrop-blur-sm">
      {/* Window Chrome + Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas/95 px-4 py-3 sm:px-5">
        <div
          role="tablist"
          aria-label="Interactive product preview"
          className="flex flex-wrap items-center gap-1"
        >
          {PREVIEW_TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`preview-panel-${id}`}
                id={`preview-tab-${id}`}
                onClick={() => handleSelectTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
          Interactive Preview · Example Data
        </span>
      </div>

      {/* Stage Body */}
      <div className="p-5 sm:p-6">
        {activeTab === 'timeline' && (
          <div
            role="tabpanel"
            id="preview-panel-timeline"
            aria-labelledby="preview-tab-timeline"
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-widest text-ink-muted">
                  Chronological Stream · Past · Present · Future
                </p>
                <p className="text-sm font-semibold text-ink">
                  Every memory, task, event, and milestone in one place
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                {(['Day', 'Week', 'Month', 'Year'] as const).map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setTimelineRange(range)}
                    className={cn(
                      'rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer',
                      timelineRange === range
                        ? 'bg-accent text-accent-foreground'
                        : 'text-ink-secondary hover:text-ink'
                    )}
                  >
                    {range}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-line rounded-xl border border-line bg-canvas">
              {TIMELINE_SAMPLE[timelineRange].map((item) => (
                <div
                  key={`${timelineRange}-${item.title}`}
                  className="grid gap-3 px-4 py-3.5 sm:grid-cols-[120px_1fr_auto] sm:items-center"
                >
                  <div className="space-y-0.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                      {item.horizon}
                    </span>
                    <p className="font-mono text-xs font-semibold text-ink">{item.time}</p>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{item.title}</p>
                      <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                        {item.type}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary">{item.detail}</p>
                  </div>
                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 py-0.5 font-mono text-[10.5px] text-ink">
                      {item.status === 'Completed' && (
                        <Check className="size-3" aria-hidden="true" />
                      )}
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'capture' && (
          <div
            role="tabpanel"
            id="preview-panel-capture"
            aria-labelledby="preview-tab-capture"
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">
                Capture text, photos, voice memos, or reminders in one line
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {CAPTURE_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCapturePresetIndex(idx)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer',
                      capturePresetIndex === idx
                        ? 'border-accent bg-accent text-accent-foreground'
                        : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                    )}
                  >
                    {preset.mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line-strong bg-canvas p-4 space-y-4">
              <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3.5 py-2.5">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted shrink-0">
                  Capture
                </span>
                <p className="flex-1 text-sm font-medium text-ink">{activeCapture.input}</p>
                <div className="hidden items-center gap-1.5 text-ink-muted sm:flex">
                  <FileText className="size-3.5" aria-hidden="true" />
                  <Camera className="size-3.5" aria-hidden="true" />
                  <Mic className="size-3.5" aria-hidden="true" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-line bg-surface p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Structured Intent
                  </p>
                  <p className="text-xs font-semibold text-ink">{activeCapture.detectedType}</p>
                </div>
                <div className="rounded-lg border border-line bg-surface p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Schedule / Storage
                  </p>
                  <p className="text-xs font-semibold text-ink">{activeCapture.detectedDate}</p>
                </div>
                <div className="rounded-lg border border-line bg-surface p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Tags
                  </p>
                  <p className="font-mono text-xs font-semibold text-ink">
                    {activeCapture.tags.join('  ')}
                  </p>
                </div>
              </div>

              <p className="text-xs text-ink-secondary">{activeCapture.note}</p>
            </div>
          </div>
        )}

        {activeTab === 'pulse' && (
          <div
            role="tabpanel"
            id="preview-panel-pulse"
            aria-labelledby="preview-tab-pulse"
            className="grid gap-5 lg:grid-cols-[1.2fr_1fr] lg:items-center"
          >
            {/* Authentic Monochrome Pixel-Matrix Alert Card */}
            <div className="rounded-xl border border-line-strong bg-canvas p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-ink">
                    <svg
                      viewBox="0 0 43 43"
                      className="size-10"
                      aria-hidden="true"
                      shapeRendering="crispEdges"
                    >
                      {pixelGrid.map((row, r) =>
                        row.split('').map((cell, c) => (
                          <rect
                            key={`${r}-${c}`}
                            x={c * 4}
                            y={r * 4}
                            width={3}
                            height={3}
                            rx={0.4}
                            fill="currentColor"
                            opacity={cell === '1' ? 1 : 0.12}
                          />
                        ))
                      )}
                    </svg>
                  </div>
                  <div className="space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                      LIFE PULSE 2.0 · LIVE ALERT
                    </p>
                    <p className="text-base font-semibold text-ink">
                      Review project proposal &amp; send feedback
                    </p>
                    <p className="font-mono text-[11px] text-ink-secondary">
                      09:00 · Repeat 2× · Max 15s · Cloud pg_cron verified
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                <span className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-foreground">
                  <Check className="size-3.5" aria-hidden="true" />
                  Mark Complete
                </span>
                <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium text-ink">
                  <CalendarClock className="size-3.5" aria-hidden="true" />
                  Snooze 15m
                </span>
                <span className="inline-flex h-8 items-center rounded-md border border-line bg-surface px-3 text-xs font-medium text-ink-secondary">
                  Dismiss
                </span>
              </div>
            </div>

            {/* Real Offline Sound Preview Controls */}
            <div className="space-y-3.5">
              <div className="space-y-1">
                <p className="font-mono text-[10.5px] uppercase tracking-widest text-ink-muted">
                  Built-In &amp; Custom Alert Sounds
                </p>
                <p className="text-sm font-semibold text-ink">
                  Test real LIFELOG chimes right here
                </p>
                <p className="text-xs text-ink-secondary">
                  Choose built-in offline chimes, record your own voice/sound clip (up to 30s), and
                  control exact repeat count and duration—with automatic Quiet Hours deferral.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PREVIEW_SOUNDS.map((sound) => (
                  <button
                    key={sound.id}
                    type="button"
                    onClick={() => {
                      stopWebPulseAlertSound();
                      setIsPlayingSound(false);
                      setSelectedSound(sound.id);
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      selectedSound === sound.id
                        ? 'border-accent bg-accent text-accent-foreground'
                        : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                    )}
                  >
                    <Volume2 className="size-3.5" aria-hidden="true" />
                    <span>{sound.label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleToggleSoundPreview}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted cursor-pointer"
              >
                {isPlayingSound ? (
                  <>
                    <Square className="size-3.5" aria-hidden="true" />
                    <span>Stop Chime Preview</span>
                  </>
                ) : (
                  <>
                    <Play className="size-3.5" aria-hidden="true" />
                    <span>Play Selected Chime</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'vault' && (
          <div
            role="tabpanel"
            id="preview-panel-vault"
            aria-labelledby="preview-tab-vault"
            className="grid gap-4 lg:grid-cols-2"
          >
            <div className="rounded-xl border border-line bg-canvas p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10.5px] uppercase tracking-widest text-ink-muted">
                  Private Memory Vault
                </p>
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-ink-secondary">
                  <Lock className="size-3" aria-hidden="true" />
                  Signed URLs Only
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { kind: 'PHOTO', label: 'Seawall sunrise', meta: '1.4 MB · Private' },
                  { kind: 'AUDIO', label: 'Idea voice memo', meta: '00:42 · Original' },
                  { kind: 'NOTE', label: 'Book highlights', meta: '#reading · Linked' },
                ].map((asset) => (
                  <div
                    key={asset.label}
                    className="rounded-lg border border-line bg-surface p-3 space-y-1.5"
                  >
                    <span className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">
                      {asset.kind}
                    </span>
                    <p className="text-xs font-semibold text-ink">{asset.label}</p>
                    <p className="font-mono text-[10px] text-ink-secondary">{asset.meta}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-canvas p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10.5px] uppercase tracking-widest text-ink-muted">
                  On This Day · Historical Resurfacing
                </p>
                <History className="size-3.5 text-ink-muted" aria-hidden="true" />
              </div>
              <div className="space-y-2.5">
                <div className="rounded-lg border border-line bg-surface p-3 space-y-1">
                  <p className="font-mono text-[10.5px] text-ink-muted">2 YEARS AGO · DEC 30</p>
                  <p className="text-xs font-semibold text-ink">
                    Moved into the new studio workspace
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Matches your local calendar date—never fabricated, hideable anytime.
                  </p>
                </div>
                <p className="font-mono text-[10.5px] text-ink-muted">
                  Only actual historical records from your own timeline ever appear here.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
