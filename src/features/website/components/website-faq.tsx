'use client';

import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utilities/cn';

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const WEBSITE_FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'without-ai',
    question: 'Does LIFELOG still work completely if I turn off AI?',
    answer:
      'Yes. Every core workflow—Living Timeline, Quick Capture (text, photo, voice), LIFE PULSE scheduled reminders, Memory Vault, On This Day, Daily Reflections, Goals, and deterministic Life Insights—works 100% without AI enabled. You can toggle AI assistance on or off anytime in Settings.',
  },
  {
    id: 'privacy',
    question: 'How is my personal history kept private?',
    answer:
      'Every user table in PostgreSQL is protected by strict Row Level Security scoped to your authenticated session. Uploaded photos and voice recordings live in a private Supabase Storage bucket accessed only through short-lived signed URLs—never permanent public links. Even our internal Operations Panel enforces a Privacy Firewall that hides all personal entries, reflections, and media.',
  },
  {
    id: 'pulse-delivery',
    question: 'Do LIFE PULSE reminders fire even when my browser or app is closed?',
    answer:
      'Yes. LIFE PULSE runs on a durable server-side PostgreSQL + pg_cron scheduler and Edge Function worker using atomic FOR UPDATE SKIP LOCKED claiming, idempotent occurrence keys, exponential retries, and timezone-aware Quiet Hours deferral. Notifications deliver via Web Push, Mobile notifications, and in-app sync.',
  },
  {
    id: 'voice-and-sounds',
    question: 'Can I dictate reminders by voice or use my own alert sound?',
    answer:
      'Yes. LIFE PULSE 2.0 supports Voice-to-Reminder dictation alongside built-in offline chimes (Standard Alert, Gentle Chime, Crisp Bell, Pixel Ping) and custom recorded alert audio (up to 30 seconds), with configurable repeat counts (1× to 5× or Loop) and max alert duration (5s–60s).',
  },
  {
    id: 'ai-grounding',
    question: 'Will AI ever modify my memories or invent past events?',
    answer:
      'Never. LIFELOG AI services operate server-side with strict grounding contracts—answers cite actual retrieved timeline entries, and proposed actions (like suggested reminders) stay approval-gated until you explicitly review and approve them. Audio transcription also requires explicit user consent.',
  },
  {
    id: 'export-delete',
    question: 'Can I export my data or permanently delete my account?',
    answer:
      'Yes. You can export your personal data in JSON format or permanently delete your entire account—including timeline entries, reminders, reflections, private media files, and authentication credentials—directly from Settings at any time.',
  },
];

export function WebsiteFaq() {
  const [openId, setOpenId] = React.useState<string | null>(WEBSITE_FAQ_ITEMS[0]?.id ?? null);

  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-surface">
      {WEBSITE_FAQ_ITEMS.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`faq-panel-${item.id}`}
              id={`faq-trigger-${item.id}`}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-muted/50 cursor-pointer"
            >
              <span className="text-sm font-semibold text-ink">{item.question}</span>
              <ChevronDown
                className={cn(
                  'size-4 shrink-0 text-ink-muted transition-transform duration-150',
                  isOpen && 'rotate-180 text-ink'
                )}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <div
                id={`faq-panel-${item.id}`}
                role="region"
                aria-labelledby={`faq-trigger-${item.id}`}
                className="px-5 pb-4 pt-0.5 text-sm leading-relaxed text-ink-secondary"
              >
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
