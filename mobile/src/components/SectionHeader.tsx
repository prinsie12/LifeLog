import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MONO_FONT, type LifelogPalette } from '../theme/tokens';

interface SectionHeaderProps {
  index: string;
  title: string;
  palette: LifelogPalette;
  right?: React.ReactNode;
}

/**
 * bryl-minimal-design numbered monospace section header: e.g. "01 — TODAY'S FLOW"
 */
export function SectionHeader({ index, title, palette, right }: SectionHeaderProps) {
  return (
    <View style={[styles.row, { borderBottomColor: palette.line }]}>
      <Text style={[styles.label, { color: palette.inkMuted }]}>
        <Text style={{ color: palette.ink }}>{index}</Text> — {title.toUpperCase()}
      </Text>
      {right ? <View>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  label: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
});
