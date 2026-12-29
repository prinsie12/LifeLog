import * as React from 'react';
import { Bell, Check, Globe, Moon, Smartphone, UserRound } from 'lucide-react';
import { cn } from '@/lib/utilities/cn';

/**
 * LIFELOG Monochrome Clock-L Emblem (reconciled from onboarding prototype
 * to LIFELOG's strict monochrome inversion design system).
 */
export function LifeLogClockEmblem({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn('size-14 text-ink', className)}
      aria-hidden="true"
      fill="none"
    >
      <circle cx="32" cy="32" r="28" fill="currentColor" />
      <rect x="30" y="16" width="5" height="19" rx="2.5" fill="var(--bg-canvas)" />
      <rect x="30" y="30" width="16" height="5" rx="2.5" fill="var(--bg-canvas)" />
      <circle cx="46" cy="18" r="3" fill="var(--bg-canvas)" opacity="0.5" />
    </svg>
  );
}

/** Screen 02: Personal Timeline architectural monochrome illustration */
export function TimelineIntroIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 148"
      className={cn('w-52 h-auto text-ink', className)}
      aria-hidden="true"
      fill="none"
    >
      <rect
        x="26"
        y="22"
        width="136"
        height="104"
        rx="12"
        fill="var(--bg-canvas)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path d="M26 48H162" stroke="var(--border-subtle)" strokeWidth="1.5" />
      <rect x="46" y="14" width="6" height="16" rx="3" fill="currentColor" />
      <rect x="136" y="14" width="6" height="16" rx="3" fill="currentColor" />
      {/* Calendar / Timeline blocks */}
      <rect x="42" y="62" width="24" height="18" rx="4" fill="var(--bg-surface-muted)" />
      <rect x="74" y="62" width="24" height="18" rx="4" fill="var(--bg-surface-muted)" />
      <rect x="106" y="62" width="24" height="18" rx="4" fill="currentColor" opacity="0.14" />
      <rect x="42" y="88" width="24" height="18" rx="4" fill="var(--bg-surface-muted)" />
      <rect x="74" y="88" width="44" height="18" rx="4" fill="currentColor" opacity="0.1" />
      {/* Chronological clock anchor */}
      <circle
        cx="166"
        cy="100"
        r="28"
        fill="currentColor"
        stroke="var(--bg-canvas)"
        strokeWidth="4"
      />
      <path
        d="M166 88V101L175 106"
        stroke="var(--bg-canvas)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Screen 03: Quick Capture (Text + Photo + Voice) architectural monochrome illustration */
export function QuickCaptureIntroIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 148"
      className={cn('w-52 h-auto text-ink', className)}
      aria-hidden="true"
      fill="none"
    >
      {/* Photo card */}
      <rect
        x="22"
        y="30"
        width="88"
        height="72"
        rx="10"
        fill="var(--bg-canvas)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <circle cx="44" cy="52" r="7" fill="currentColor" opacity="0.2" />
      <path
        d="M30 92L54 68L72 84L84 74L102 92H30Z"
        fill="currentColor"
        opacity="0.85"
      />
      {/* Text note card */}
      <rect
        x="118"
        y="22"
        width="76"
        height="54"
        rx="10"
        fill="var(--bg-canvas)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect x="130" y="36" width="52" height="5" rx="2.5" fill="currentColor" opacity="0.75" />
      <rect x="130" y="47" width="42" height="4" rx="2" fill="currentColor" opacity="0.3" />
      <rect x="130" y="57" width="32" height="4" rx="2" fill="currentColor" opacity="0.2" />
      {/* Voice mic capsule */}
      <circle
        cx="154"
        cy="104"
        r="26"
        fill="currentColor"
        stroke="var(--bg-canvas)"
        strokeWidth="4"
      />
      <rect x="148" y="90" width="12" height="18" rx="6" fill="var(--bg-canvas)" />
      <path
        d="M142 103C142 109.6 147.4 115 154 115C160.6 115 166 109.6 166 103M154 115V120"
        stroke="var(--bg-canvas)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Screen 04: Intelligent Assistant & Reminders architectural monochrome illustration */
export function AssistantIntroIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 148"
      className={cn('w-52 h-auto text-ink', className)}
      aria-hidden="true"
      fill="none"
    >
      {/* Assistant core emblem */}
      <rect
        x="48"
        y="26"
        width="96"
        height="72"
        rx="20"
        fill="var(--bg-canvas)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect x="64" y="42" width="64" height="36" rx="12" fill="currentColor" />
      <circle cx="84" cy="60" r="5" fill="var(--bg-canvas)" />
      <circle cx="108" cy="60" r="5" fill="var(--bg-canvas)" />
      <path d="M96 14V26" stroke="var(--border-strong)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="96" cy="12" r="4" fill="currentColor" />
      {/* Grounded suggestion pill */}
      <rect
        x="112"
        y="84"
        width="84"
        height="42"
        rx="10"
        fill="currentColor"
        stroke="var(--bg-canvas)"
        strokeWidth="3"
      />
      <rect x="124" y="98" width="54" height="4.5" rx="2" fill="var(--bg-canvas)" />
      <rect x="124" y="108" width="38" height="4" rx="2" fill="var(--bg-canvas)" opacity="0.55" />
    </svg>
  );
}

/** Reusable circular monochrome emblem wrapper for Screens 07, 08, 09, 10, 11, 12, 16 */
export function StepEmblem({
  kind,
  className,
}: {
  kind: 'verified' | 'about' | 'timezone' | 'appearance' | 'reminders' | 'permission' | 'complete';
  className?: string;
}) {
  if (kind === 'verified' || kind === 'complete') {
    return (
      <div
        className={cn(
          'mx-auto flex size-16 items-center justify-center rounded-full bg-accent text-accent-foreground',
          className
        )}
        aria-hidden="true"
      >
        <Check className="size-8 stroke-[2.5]" />
      </div>
    );
  }

  const Icon =
    kind === 'about'
      ? UserRound
      : kind === 'timezone'
        ? Globe
        : kind === 'appearance'
          ? Moon
          : kind === 'reminders'
            ? Bell
            : Smartphone;

  return (
    <div
      className={cn(
        'mx-auto flex size-16 items-center justify-center rounded-full border border-line-strong bg-surface-muted text-ink',
        className
      )}
      aria-hidden="true"
    >
      <Icon className="size-7 stroke-[1.75]" />
    </div>
  );
}
