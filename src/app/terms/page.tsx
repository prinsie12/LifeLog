import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { WebsiteFooter } from '@/features/website/components/website-footer';
import { WebsiteHeader } from '@/features/website/components/website-header';
import { WebsiteSideRails } from '@/features/website/components/website-side-rails';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Plain-English Terms of Service for LIFELOG covering personal data ownership, acceptable use, optional AI features, and account controls.',
};

const TERMS_SECTIONS = [
  {
    num: '01',
    title: 'Ownership of Your Personal Content',
    body: [
      'You retain full ownership of every memory, activity, reflection, goal, reminder, photograph, and audio recording you store in LIFELOG. You grant LIFELOG only the limited technical permission required to store, synchronize, back up, and display your content back to you across your authorized devices.',
    ],
  },
  {
    num: '02',
    title: 'Account Security & Responsibilities',
    body: [
      'You are responsible for maintaining the confidentiality of your login credentials and ensuring the accuracy of your account email address for verification and password recovery. Notify us immediately if you suspect unauthorized access to your account.',
    ],
  },
  {
    num: '03',
    title: 'Optional AI Features & Approval Boundaries',
    body: [
      'AI-powered search, summarization, voice transcription, and contextual suggestions are optional assistive features. While LIFELOG grounds AI outputs in your retrieved records and requires approval before creating reminders, AI outputs are informational aids and should not be relied upon for medical, legal, financial, or emergency decisions.',
    ],
  },
  {
    num: '04',
    title: 'Reminder Delivery Best Efforts',
    body: [
      'LIFE PULSE uses durable server-side scheduling, retry policies, and delivery logs to deliver timely alerts. However, final delivery of browser Web Push or mobile device alerts depends on third-party operating system permissions, browser settings, network availability, and device Do Not Disturb policies. Do not rely on LIFELOG as a sole life-safety or emergency alert mechanism.',
    ],
  },
  {
    num: '05',
    title: 'Acceptable Use & Service Protection',
    body: [
      'You agree not to misuse LIFELOG infrastructure, attempt to bypass Row Level Security or access controls, upload malicious files, or abuse API/AI rate limits. Accounts violating security boundaries may be suspended to protect platform integrity.',
    ],
  },
  {
    num: '06',
    title: 'Export & Termination',
    body: [
      'You may export your personal archive or permanently delete your account at any time inside Settings. Upon permanent deletion, your personal data and private media attachments are erased in accordance with our Privacy Policy.',
    ],
  },
] as const;

export default function TermsOfServicePage() {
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
                  Service Agreement
                </p>
                <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  Terms of Service
                </h1>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink-secondary">
                <FileText className="size-3.5 text-ink" aria-hidden="true" />
                <span>Effective December 2026</span>
              </span>
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              Clear, plain-English terms governing your use of the LIFELOG Web PWA and Mobile
              applications.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {TERMS_SECTIONS.map((section) => (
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
            <span>Want details on how your data is protected?</span>
            <Link href="/privacy" className="font-semibold text-ink hover:underline">
              Read Privacy Policy →
            </Link>
          </div>
        </div>
      </main>

      <WebsiteFooter />
    </div>
  );
}
