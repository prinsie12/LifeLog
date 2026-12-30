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
    question: 'Does LIFELOG work without AI?',
    answer:
      'Yes. Timeline, Quick Capture, LIFE PULSE reminders, Memory Vault, Reflections, Goals, and Insights all work 100% with AI turned off.',
  },
  {
    id: 'privacy',
    question: 'How is my data kept private?',
    answer:
      'Every table enforces PostgreSQL Row Level Security scoped to your account, and photos or voice clips stay in private storage behind short-lived signed URLs.',
  },
  {
    id: 'pulse-delivery',
    question: 'Do reminders fire when the browser is closed?',
    answer:
      'Yes. LIFE PULSE runs server-side via PostgreSQL pg_cron with retries, Quiet Hours deferral, and Web Push delivery.',
  },
  {
    id: 'voice-and-sounds',
    question: 'Can I use voice dictation or custom alert sounds?',
    answer:
      'Yes. Dictate reminders by voice, pick built-in chimes or record a custom clip (up to 30s), and set exact repeat counts and duration.',
  },
  {
    id: 'ai-grounding',
    question: 'Will AI ever edit or invent my memories?',
    answer:
      'Never. AI stays grounded in your real entries and requires explicit approval before creating any reminder or change.',
  },
  {
    id: 'export-delete',
    question: 'Can I export or permanently delete everything?',
    answer:
      'Yes. Export your full archive as JSON or permanently erase your account and media anytime in Settings.',
  },
];

export function WebsiteFaq() {
  const [openId, setOpenId] = React.useState<string | null>(WEBSITE_FAQ_ITEMS[0]?.id ?? null);

  return (
    <div className="divide-y divide-line border-y border-line bg-transparent">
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
              className="flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-ink cursor-pointer"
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
                className="pb-4 text-sm leading-relaxed text-ink-secondary"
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
