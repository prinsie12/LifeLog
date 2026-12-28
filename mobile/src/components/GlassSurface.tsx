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
 * Clean, flat frosted glass surface with crisp hairline border and zero
 * shadows, elevations, or Android BlurView self-blur halos around buttons.
 */
export function GlassSurface({
  palette,
  radius = 12,
  strong = false,
  borderColor,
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
          borderColor: borderColor ?? palette.line,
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
    borderWidth: 1,
  },
  innerContent: {
    position: 'relative',
  },
});
