import { cn } from '@/lib/utilities/cn';

/**
 * LIFELOG icon mark — swaps cleanly between light and dark mode via CSS
 * with zero client JS or hydration flash.
 */
export function LifeLogMark({
  className,
  alt = '',
}: {
  className?: string;
  alt?: string;
}) {
  const isDecorative = alt === '';
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/lifelog-mark.png"
        alt={alt}
        aria-hidden={isDecorative || undefined}
        className="h-full w-full object-contain dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/lifelog-mark-dark.png"
        alt={alt}
        aria-hidden={isDecorative || undefined}
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}

/**
 * LIFELOG vertical hero lockup (high-res icon mark + crisp wordmark).
 */
export function LifeLogFullLogo({
  className,
  alt = 'LIFELOG',
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <span className={cn('inline-flex flex-col items-center gap-3', className)}>
      <LifeLogMark className="size-24 sm:size-28" alt={alt} />
      <span className="text-xl sm:text-2xl font-extrabold tracking-[0.22em] text-ink">
        LIFELOG
      </span>
    </span>
  );
}
