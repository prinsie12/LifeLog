import { cn } from '@/lib/utilities/cn';

/**
 * LIFELOG Brand Mark (emblem only) — swaps seamlessly between light and dark
 * transparent PNGs via CSS so SSR and initial hydration have zero theme flash.
 */
export function LifelogMark({
  className,
  decorative = true,
}: {
  className?: string;
  decorative?: boolean;
}) {
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      aria-hidden={decorative ? true : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/lifelog-mark.png"
        alt={decorative ? '' : 'LIFELOG'}
        className="size-full object-contain block dark:hidden"
        draggable={false}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/lifelog-mark-dark.png"
        alt={decorative ? '' : 'LIFELOG'}
        className="size-full object-contain hidden dark:block"
        draggable={false}
      />
    </span>
  );
}

/**
 * LIFELOG Full Lockup (emblem + wordmark) — swaps cleanly between light and dark modes.
 */
export function LifelogLogo({
  className,
}: {
  className?: string;
}) {
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/lifelog-logo.png"
        alt="LIFELOG"
        className="h-full w-auto object-contain block dark:hidden"
        draggable={false}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/lifelog-logo-dark.png"
        alt="LIFELOG"
        className="h-full w-auto object-contain hidden dark:block"
        draggable={false}
      />
    </span>
  );
}
