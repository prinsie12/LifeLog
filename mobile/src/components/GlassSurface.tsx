import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LifelogPalette } from '../theme/tokens';

interface GlassSurfaceProps {
  palette: LifelogPalette;
  intensity?: number;
  radius?: number;
  strong?: boolean;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Pure white (light) / elevated dark (dark) borderless card container with zero
 * outlines or drop shadows. Stands out cleanly against the soft canvas backdrop.
 */
export function GlassSurface({
  palette,
  radius = 16,
  strong = false,
  style,
  contentStyle,
  children,
}: GlassSurfaceProps) {
  return (
    <View
      style={[
        styles.shell,
        {
          borderRadius: radius,
          backgroundColor: strong ? palette.glassStrongFill : palette.glassFill,
        },
        style,
      ]}
    >
      <View style={[styles.innerContent, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    overflow: 'hidden',
    borderWidth: 0,
  },
  innerContent: {
    position: 'relative',
  },
});
