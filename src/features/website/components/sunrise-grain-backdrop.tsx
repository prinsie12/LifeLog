import * as React from 'react';
import { cn } from '@/lib/utilities/cn';

/**
 * Tactile risograph-grain radial sunrise backdrop adapted to LIFELOG Blue & Warm Cream.
 *
 * Uses transparent canvas edges and smooth feathered masks into `var(--bg-canvas)` so
 * there is NEVER a hard horizontal cut between sections.
 */
export function SunriseGrainBackdrop({
  variant = 'hero',
  className,
}: {
  variant?: 'hero' | 'cta' | 'ambient';
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, '');
  const stippleId = `lifelog-stipple-${uid}`;
  const grainId = `lifelog-grain-${uid}`;
  const lightGradId = `lifelog-sun-light-${uid}`;
  const darkGradId = `lifelog-sun-dark-${uid}`;

  if (variant === 'ambient') {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 overflow-hidden select-none',
          className
        )}
      >
        {/* Subtle continuous atmospheric blue-and-cream washes drifting softly across middle sections */}
        <div
          className="absolute inset-0 block dark:hidden"
          style={{
            background: [
              'radial-gradient(58% 36% at 88% 24%, rgba(37, 99, 235, 0.11) 0%, rgba(96, 165, 250, 0.05) 42%, rgba(255, 255, 255, 0) 76%)',
              'radial-gradient(62% 38% at 10% 56%, rgba(37, 99, 235, 0.1) 0%, rgba(251, 244, 224, 0.16) 44%, rgba(255, 255, 255, 0) 76%)',
              'radial-gradient(56% 34% at 84% 84%, rgba(59, 130, 246, 0.09) 0%, rgba(255, 255, 255, 0) 72%)',
            ].join(', '),
          }}
        />
        <div
          className="absolute inset-0 hidden dark:block"
          style={{
            background: [
              'radial-gradient(58% 36% at 88% 24%, rgba(37, 99, 235, 0.16) 0%, rgba(30, 64, 175, 0.06) 45%, rgba(10, 10, 10, 0) 76%)',
              'radial-gradient(62% 38% at 10% 56%, rgba(37, 99, 235, 0.15) 0%, rgba(29, 78, 216, 0.05) 46%, rgba(10, 10, 10, 0) 76%)',
              'radial-gradient(56% 34% at 84% 84%, rgba(59, 130, 246, 0.13) 0%, rgba(10, 10, 10, 0) 72%)',
            ].join(', '),
          }}
        />
      </div>
    );
  }

  const isHero = variant === 'hero';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none',
        className
      )}
    >
      {/* Atmospheric gradient anchored cleanly over transparent canvas (no hard rectangle edge) */}
      <div
        className="absolute inset-0 block dark:hidden"
        style={{
          background: isHero
            ? 'radial-gradient(88% 66% at 50% 82%, #FDF9EE 0%, #DCE9FF 22%, #528BF7 44%, #1F5AE0 60%, rgba(191, 215, 255, 0.36) 76%, rgba(255, 255, 255, 0) 92%)'
            : 'radial-gradient(86% 78% at 50% 62%, #FDF9EE 0%, #C5DCFF 14%, #316FEF 38%, #1A4FD4 58%, rgba(147, 190, 255, 0.28) 78%, rgba(255, 255, 255, 0) 96%)',
        }}
      />
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          background: isHero
            ? 'radial-gradient(88% 66% at 50% 82%, rgba(246, 240, 224, 0.22) 0%, rgba(92, 148, 255, 0.4) 24%, rgba(26, 78, 204, 0.52) 48%, rgba(13, 30, 74, 0.34) 72%, rgba(10, 10, 10, 0) 92%)'
            : 'radial-gradient(86% 78% at 50% 62%, rgba(246, 240, 224, 0.22) 0%, rgba(78, 136, 255, 0.44) 20%, rgba(21, 68, 184, 0.64) 48%, rgba(11, 24, 58, 0.38) 74%, rgba(10, 10, 10, 0) 96%)',
        }}
      />

      {/* Stippled risograph horizon dome with soft edge fade so it never clips abruptly */}
      <svg
        viewBox="0 0 1200 760"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <filter
            id={stippleId}
            x="-20%"
            y="-20%"
            width="140%"
            height="140%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.52"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="64"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <filter
            id={grainId}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="3"
              stitchTiles="stitch"
              result="fineGrain"
            />
            <feColorMatrix type="saturate" values="0" in="fineGrain" />
          </filter>

          <radialGradient id={lightGradId} cx="50%" cy="62%" r="54%" fx="50%" fy="68%">
            <stop offset="0%" stopColor="#FDF9EE" stopOpacity="0.95" />
            <stop offset="26%" stopColor="#9EC0FF" stopOpacity="0.82" />
            <stop offset="56%" stopColor="#1D56DE" stopOpacity="0.9" />
            <stop offset="82%" stopColor="#2A65EC" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={darkGradId} cx="50%" cy="62%" r="54%" fx="50%" fy="68%">
            <stop offset="0%" stopColor="#F5EFE0" stopOpacity="0.32" />
            <stop offset="26%" stopColor="#72A6FF" stopOpacity="0.44" />
            <stop offset="58%" stopColor="#1D56DE" stopOpacity="0.58" />
            <stop offset="84%" stopColor="#10348C" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0A0A0A" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse
          cx="600"
          cy={isHero ? 560 : 410}
          rx={isHero ? 580 : 540}
          ry={isHero ? 360 : 300}
          fill={`url(#${lightGradId})`}
          filter={`url(#${stippleId})`}
          className="block dark:hidden"
        />

        <ellipse
          cx="600"
          cy={isHero ? 560 : 410}
          rx={isHero ? 580 : 540}
          ry={isHero ? 360 : 300}
          fill={`url(#${darkGradId})`}
          filter={`url(#${stippleId})`}
          className="hidden dark:block"
        />

        <rect
          width="1200"
          height="760"
          filter={`url(#${grainId})`}
          opacity="0.14"
          className="mix-blend-overlay dark:opacity-[0.12]"
        />
      </svg>

      {/* Seamless top & bottom canvas feathering — guarantees ZERO hard horizontal cuts */}
      {isHero ? (
        <>
          <div
            className="absolute inset-x-0 top-0 h-52"
            style={{
              background:
                'linear-gradient(to bottom, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 55%, transparent) 50%, transparent 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-44"
            style={{
              background:
                'linear-gradient(to top, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 62%, transparent) 48%, transparent 100%)',
            }}
          />
        </>
      ) : (
        <>
          <div
            className="absolute inset-x-0 top-0 h-36"
            style={{
              background:
                'linear-gradient(to bottom, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 55%, transparent) 48%, transparent 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-32"
            style={{
              background:
                'linear-gradient(to top, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 45%, transparent) 45%, transparent 100%)',
            }}
          />
        </>
      )}
    </div>
  );
}
