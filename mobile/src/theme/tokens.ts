import { Platform } from 'react-native';
import type { TimelineEntryType } from '../types/domain';

export const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

/**
 * bryl-minimal-design tight corner radii ladder (16 / 12 / 8 / 6px)
 */
export const RADII = {
  dock: 20,
  card: 14,
  surface: 12,
  control: 8,
  chip: 6,
  pill: 999,
} as const;

export interface TypeColorSet {
  fg: string;
  bg: string;
  border: string;
}

export interface LifelogPalette {
  mode: 'light' | 'dark';
  canvas: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  glassFill: string;
  glassStrongFill: string;
  glassBorder: string;
  glassSubtleBorder: string;
  glassNavFill: string;
  blurTint: 'light' | 'dark';
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  line: string;
  lineStrong: string;
  accent: string;
  accentForeground: string;
  accentSoft: string;
  accentSoftForeground: string;
  success: string;
  successBg: string;
  successBorder: string;
  warning: string;
  warningBg: string;
  warningBorder: string;
  danger: string;
  dangerBg: string;
  dangerBorder: string;
  timelineRail: string;
  timelinePast: string;
  timelinePresent: string;
  timelineFuture: string;
  typeColors: Record<TimelineEntryType, TypeColorSet>;
}

const LIGHT_MONO_TYPE: TypeColorSet = {
  fg: '#0A0A0A',
  bg: '#F5F5F5',
  border: '#E5E5E5',
};

const DARK_MONO_TYPE: TypeColorSet = {
  fg: '#FAFAFA',
  bg: '#1A1A1A',
  border: '#2E2E2E',
};

/**
 * Strict Monochrome Light Palette (bryl-minimal-design)
 * Pure white canvas, #0A0A0A ink, 9-step neutral gray ramp, inversion contrast.
 */
export const LIGHT_PALETTE: LifelogPalette = {
  mode: 'light',
  canvas: '#FFFFFF',
  surface: '#FAFAFA',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F5F5F5',
  glassFill: 'rgba(250, 250, 250, 0.92)',
  glassStrongFill: '#FFFFFF',
  glassBorder: '#E5E5E5',
  glassSubtleBorder: '#E5E5E5',
  glassNavFill: 'rgba(255, 255, 255, 0.90)',
  blurTint: 'light',
  ink: '#0A0A0A',
  inkSecondary: '#525252',
  inkMuted: '#737373',
  line: '#E5E5E5',
  lineStrong: '#D4D4D4',
  accent: '#0A0A0A',
  accentForeground: '#FFFFFF',
  accentSoft: '#F5F5F5',
  accentSoftForeground: '#0A0A0A',
  success: '#0A0A0A',
  successBg: '#F5F5F5',
  successBorder: '#D4D4D4',
  warning: '#262626',
  warningBg: '#F5F5F5',
  warningBorder: '#D4D4D4',
  danger: '#0A0A0A',
  dangerBg: '#F5F5F5',
  dangerBorder: '#A3A3A3',
  timelineRail: '#E5E5E5',
  timelinePast: '#A3A3A3',
  timelinePresent: '#0A0A0A',
  timelineFuture: '#737373',
  typeColors: {
    memory: LIGHT_MONO_TYPE,
    activity: LIGHT_MONO_TYPE,
    event: LIGHT_MONO_TYPE,
    goal: LIGHT_MONO_TYPE,
    milestone: LIGHT_MONO_TYPE,
    reflection: LIGHT_MONO_TYPE,
  },
};

/**
 * Strict Monochrome Dark Palette (bryl-minimal-design)
 * Clean inversion: #0A0A0A canvas, #FAFAFA ink, solid white buttons with black ink.
 */
export const DARK_PALETTE: LifelogPalette = {
  mode: 'dark',
  canvas: '#0A0A0A',
  surface: '#121212',
  surfaceElevated: '#171717',
  surfaceMuted: '#1F1F1F',
  glassFill: 'rgba(18, 18, 18, 0.92)',
  glassStrongFill: '#121212',
  glassBorder: '#262626',
  glassSubtleBorder: '#262626',
  glassNavFill: 'rgba(10, 10, 10, 0.90)',
  blurTint: 'dark',
  ink: '#FAFAFA',
  inkSecondary: '#A3A3A3',
  inkMuted: '#8A8A8A',
  line: '#262626',
  lineStrong: '#404040',
  accent: '#FAFAFA',
  accentForeground: '#0A0A0A',
  accentSoft: '#1F1F1F',
  accentSoftForeground: '#FAFAFA',
  success: '#FAFAFA',
  successBg: '#1F1F1F',
  successBorder: '#404040',
  warning: '#D4D4D4',
  warningBg: '#1F1F1F',
  warningBorder: '#404040',
  danger: '#FAFAFA',
  dangerBg: '#1F1F1F',
  dangerBorder: '#525252',
  timelineRail: '#262626',
  timelinePast: '#737373',
  timelinePresent: '#FAFAFA',
  timelineFuture: '#A3A3A3',
  typeColors: {
    memory: DARK_MONO_TYPE,
    activity: DARK_MONO_TYPE,
    event: DARK_MONO_TYPE,
    goal: DARK_MONO_TYPE,
    milestone: DARK_MONO_TYPE,
    reflection: DARK_MONO_TYPE,
  },
};
