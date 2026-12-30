import * as React from 'react';
import { cn } from '@/lib/utilities/cn';

/**
 * Tactile risograph-grain radial sunrise backdrop adapted to LIFELOG Blue & Warm Cream.
 *
 * Pure CSS + static inline SVG (feTurbulence + feDisplacementMap) so the stippled
 * horizon dissolve renders crisply at any viewport width with zero external assets
 * and adapts seamlessly to both Light and Dark themes.
 */
export function SunriseGrainBackdrop({
  variant = 'hero',
  className,
}: {
  variant?: 'hero' | 'cta';
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, '');
  const stippleId = `lifelog-stipple-${uid}`;
  const grainId = `lifelog-grain-${uid}`;
  const lightGradId = `lifelog-sun-light-${uid}`;
  const darkGradId = `lifelog-sun-dark-${uid}`;

  const isHero = variant === 'hero';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none',
        className
      )}
    >
      {/* Base airy sky-tint canvas (light) / deep midnight navy (dark) */}
      <div className="absolute inset-0 bg-[#EEF4FF] dark:bg-[#070C18]" />

      {/* Smooth atmospheric foundation gradient */}
      <div
        className="absolute inset-0 block dark:hidden"
        style={{
          background: isHero
            ? 'radial-gradient(92% 76% at 50% 104%, #FBF7EC 0%, #E7F0FF 24%, #5B8FF9 46%, #245FE3 61%, rgba(199, 219, 255, 0.45) 78%, rgba(238, 244, 255, 0) 94%)'
            : 'radial-gradient(88% 125% at 50% 118%, #FBF7EC 0%, #D9E8FF 24%, #4580F5 48%, #1E55D6 66%, rgba(199, 219, 255, 0.35) 84%, rgba(238, 244, 255, 0) 100%)',
        }}
      />
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          background: isHero
            ? 'radial-gradient(92% 78% at 50% 105%, rgba(246, 240, 224, 0.24) 0%, rgba(92, 148, 255, 0.42) 26%, rgba(26, 78, 204, 0.56) 52%, rgba(13, 30, 74, 0.45) 76%, rgba(7, 12, 24, 0) 95%)'
            : 'radial-gradient(88% 125% at 50% 118%, rgba(246, 240, 224, 0.22) 0%, rgba(78, 136, 255, 0.4) 28%, rgba(21, 68, 184, 0.54) 56%, rgba(11, 24, 58, 0.4) 80%, rgba(7, 12, 24, 0) 100%)',
        }}
      />

      {/* Stippled risograph horizon dome — authentic grainy particle dissolve along the arc */}
      <svg
        viewBox="0 0 1200 760"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <filter
            id={stippleId}
            x="-15%"
            y="-15%"
            width="130%"
            height="130%"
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
              scale="62"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <filter id={grainId} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="3"
              stitchTiles="stitch"
              result="fineGrain"
            />
            <feColorMatrix type="saturate" values="0" in="fineGrain" />
          </filter>

          <radialGradient id={lightGradId} cx="50%" cy="100%" r="72%" fx="50%" fy="98%">
            <stop offset="0%" stopColor="#FDF9EE" stopOpacity="1" />
            <stop offset="28%" stopColor="#F5EFE0" stopOpacity="0.96" />
            <stop offset="52%" stopColor="#4F89F6" stopOpacity="0.92" />
            <stop offset="76%" stopColor="#1D56DE" stopOpacity="0.95" />
            <stop offset="93%" stopColor="#1A4EC9" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#EEF4FF" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={darkGradId} cx="50%" cy="100%" r="72%" fx="50%" fy="98%">
            <stop offset="0%" stopColor="#F5EFE0" stopOpacity="0.34" />
            <stop offset="28%" stopColor="#72A6FF" stopOpacity="0.46" />
            <stop offset="58%" stopColor="#1D56DE" stopOpacity="0.62" />
            <stop offset="86%" stopColor="#10348C" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#070C18" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Light mode stippled dome */}
        <ellipse
          cx="600"
          cy={isHero ? 740 : 775}
          rx={isHero ? 650 : 610}
          ry={isHero ? 500 : 510}
          fill={`url(#${lightGradId})`}
          filter={`url(#${stippleId})`}
          className="block dark:hidden"
        />

        {/* Dark mode stippled dome */}
        <ellipse
          cx="600"
          cy={isHero ? 740 : 775}
          rx={isHero ? 650 : 610}
          ry={isHero ? 500 : 510}
          fill={`url(#${darkGradId})`}
          filter={`url(#${stippleId})`}
          className="hidden dark:block"
        />

        {/* Subtle tactile fine paper grain overlay across entire band */}
        <rect
          width="1200"
          height="760"
          filter={`url(#${grainId})`}
          opacity="0.16"
          className="mix-blend-overlay dark:opacity-[0.14]"
        />
      </svg>

      {/* Crisp top readability veil so typography stays effortless to read */}
      <div
        className={cn(
          'absolute inset-x-0 top-0 block dark:hidden',
          isHero ? 'h-56' : 'h-40'
        )}
        style={{
          background:
            'linear-gradient(to bottom, rgba(238, 244, 255, 0.88) 0%, rgba(238, 244, 255, 0.48) 55%, rgba(238, 244, 255, 0) 100%)',
        }}
      />
      <div
        className={cn(
          'absolute inset-x-0 top-0 hidden dark:block',
          isHero ? 'h-56' : 'h-40'
        )}
        style={{
          background:
            'linear-gradient(to bottom, rgba(7, 12, 24, 0.9) 0%, rgba(7, 12, 24, 0.48) 55%, rgba(7, 12, 24, 0) 100%)',
        }}
      />
    </div>
  );
}
