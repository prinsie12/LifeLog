import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { LifelogPalette } from '../theme/tokens';

/**
 * Clean, plain canvas background with zero decorative shapes or gradients.
 */
export function GlassBackdrop({ palette }: { palette: LifelogPalette }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: palette.canvas }]} />;
}
