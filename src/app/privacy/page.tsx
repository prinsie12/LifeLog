import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { WebsiteFooter } from '@/features/website/components/website-footer';
import { WebsiteHeader } from '@/features/website/components/website-header';
import { WebsiteSideRails } from '@/features/website/components/website-side-rails';

export const metadata: Metadata = {
  title: 'Privacy Policy & Data Processing Disclosure',
  description:
    'How LIFELOG isolates, stores, protects, exports, and deletes your personal timeline history and private attachments.',
};

const PRIVACY_SECTIONS = [
  {
    num: '01',
    title: 'What Personal Data LIFELOG Stores',
    body: [
      'When you create a LIFELOG account, we store the information required to operate your personal timeline: your email address, display name, preferred IANA timezone, theme and notification preferences, timeline entries (memories, activities, events, goals, milestones, and daily reflections), reminders, delivery logs, and any photographs, voice recordings, or custom alert sounds you choose to upload.',
      'We do not collect third-party advertising profiles, sell personal data, or embed ad-tracking SDKs.',
    ],
  },
  {
    num: '02',
    title: 'Database Isolation & Private Media Storage',
    body: [
      'All personal records live in Supabase PostgreSQL with Row Level Security (RLS) enforced on every user-owned table. Every database read and write is scoped strictly to your server-verified authenticated session—one account can never read, modify, or delete another account’s records.',
      'Uploaded photos, voice recordings, and custom alert clips are stored in a private Supabase Storage bucket (lifelog-media). Files are served exclusively through short-lived, authorized signed URLs rather than permanent public links.',
    ],
  },
  {
    num: '03',
    title: 'Optional AI & Voice Processing Consent',
    body: [
      'LIFELOG is designed to work completely without AI. AI assistance—including semantic memory retrieval, related-memory suggestions, weekly/monthly summaries, and Voice-to-Reminder transcription—is optional and can be disabled anytime in Settings.',
      'When enabled, AI runs strictly on server-side services using only the minimum context needed for your request. Audio transcription requires your explicit consent. AI never silently modifies memories, deletes records, or creates reminders without your explicit approval. Operational AI telemetry logs track only request counts, token volume, latency, and error codes—never your prompt text or personal memories.',
    ],
  },
  {
    num: '04',
    title: 'Admin Privacy Firewall & Security Auditing',
    body: [
      'Internal operations access requires server-verified administrator credentials and is protected by a Privacy Firewall: administrative views expose only aggregate counts, account status, scheduler health, and token totals—never timeline text, reflections, reminder contents, or signed URLs for personal files. Every administrative support action is recorded in an append-only audit log.',
    ],
  },
  {
    num: '05',
    title: 'Notifications & Background Reminder Delivery',
    body: [
      'To deliver scheduled LIFE PULSE reminders reliably even when the app is closed, our server-side PostgreSQL scheduler and background worker process due reminder timings and delivery outcomes in your configured timezone. Browser Web Push payloads remain minimal and never embed photographs, voice recordings, or full private entry contents.',
    ],
  },
  {
    num: '06',
    title: 'Your Control: Data Export & Permanent Account Deletion',
    body: [
      'Your memories belong exclusively to you. At any time from Settings, you can export your personal data as structured JSON or permanently delete your account. Permanent account deletion removes your profile, settings, timeline entries, reflections, reminders, notifications, AI suggestions, private storage files, and authentication record.',
    ],
  },
] as const;

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh w-full bg-canvas text-ink flex flex-col">
      <WebsiteHeader />

      <main className="relative w-full flex-1 px-6 py-12 sm:px-10 lg:px-16 lg:py-16">
        <WebsiteSideRails />
        <div className="relative z-10 mx-auto w-full max-w-6xl space-y-10">
          <div className="space-y-4 border-b border-line pb-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted hover:text-ink transition-colors"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Back to LIFELOG</span>
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                  Trust &amp; Transparency
                </p>
                <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  Privacy Policy &amp; Data Processing Disclosure
                </h1>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink-secondary">
                <ShieldCheck className="size-3.5 text-ink" aria-hidden="true" />
                <span>Effective December 2026</span>
              </span>
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              LIFELOG stores sensitive personal history—memories, reflections, schedules, photos,
              and voice notes. Privacy and strict user isolation are foundational architecture, not
              an afterthought.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {PRIVACY_SECTIONS.map((section) => (
              <section
                key={section.num}
                className="rounded-xl border border-line bg-surface p-6 space-y-3"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
                    {section.num}
                  </span>
                  <h2 className="text-base font-semibold text-ink">{section.title}</h2>
                </div>
                <div className="space-y-2.5 text-sm leading-relaxed text-ink-secondary">
                  {section.body.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface px-6 py-4 text-xs text-ink-secondary">
            <span>Looking for service usage rules?</span>
            <Link href="/terms" className="font-semibold text-ink hover:underline">
              Read Terms of Service →
            </Link>
          </div>
        </div>
      </main>

      <WebsiteFooter />
    </div>
  );
}
