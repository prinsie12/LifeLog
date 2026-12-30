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
 * Strict Monochrome Light Palette (Soft Canvas + Pure White Borderless Cards)
 * Soft #F4F5F7 canvas makes pure #FFFFFF cards stand out crisply with zero outlines.
 */
export const LIGHT_PALETTE: LifelogPalette = {
  mode: 'light',
  canvas: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EFEFF3',
  glassFill: '#FFFFFF',
  glassStrongFill: '#FFFFFF',
  glassBorder: 'transparent',
  glassSubtleBorder: 'transparent',
  glassNavFill: 'rgba(255, 255, 255, 0.96)',
  blurTint: 'light',
  ink: '#0A0A0A',
  inkSecondary: '#525252',
  inkMuted: '#737373',
  line: '#E6E7EC',
  lineStrong: '#D5D7DF',
  accent: '#0A0A0A',
  accentForeground: '#FFFFFF',
  accentSoft: '#EFEFF3',
  accentSoftForeground: '#0A0A0A',
  success: '#0A0A0A',
  successBg: '#EFEFF3',
  successBorder: 'transparent',
  warning: '#262626',
  warningBg: '#EFEFF3',
  warningBorder: 'transparent',
  danger: '#0A0A0A',
  dangerBg: '#EFEFF3',
  dangerBorder: 'transparent',
  timelineRail: '#E2E4EA',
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
 * Strict Monochrome Dark Palette (Obsidian Canvas + Elevated Borderless Cards)
 * Clean inversion: #0A0A0C canvas with crisp elevated #161619 borderless cards.
 */
export const DARK_PALETTE: LifelogPalette = {
  mode: 'dark',
  canvas: '#0A0A0C',
  surface: '#161619',
  surfaceElevated: '#1C1C21',
  surfaceMuted: '#222228',
  glassFill: '#161619',
  glassStrongFill: '#1A1A1F',
  glassBorder: 'transparent',
  glassSubtleBorder: 'transparent',
  glassNavFill: 'rgba(22, 22, 26, 0.96)',
  blurTint: 'dark',
  ink: '#FAFAFA',
  inkSecondary: '#A3A3A3',
  inkMuted: '#8A8A8A',
  line: '#26262C',
  lineStrong: '#3A3A44',
  accent: '#FAFAFA',
  accentForeground: '#0A0A0A',
  accentSoft: '#222228',
  accentSoftForeground: '#FAFAFA',
  success: '#FAFAFA',
  successBg: '#222228',
  successBorder: 'transparent',
  warning: '#D4D4D4',
  warningBg: '#222228',
  warningBorder: 'transparent',
  danger: '#FAFAFA',
  dangerBg: '#222228',
  dangerBorder: 'transparent',
  timelineRail: '#26262C',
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
