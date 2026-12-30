import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { formatShortDate, formatTime } from '../lib/dates';
import type { LifelogPalette } from '../theme/tokens';

interface DateTimeFieldProps {
  value: Date;
  onChange: (nextDate: Date) => void;
  palette: LifelogPalette;
  mode?: 'datetime' | 'date' | 'time';
  label?: string;
}

/**
 * Native Date & Time picker with zero-shadow flat glass buttons.
 * Uses imperative DateTimePickerAndroid.open() on Android and inline compact
 * DateTimePicker on iOS.
 */
export function DateTimeField({
  value,
  onChange,
  palette,
  mode = 'datetime',
  label,
}: DateTimeFieldProps) {
  const [iosPickerMode, setIosPickerMode] = React.useState<'date' | 'time' | null>(null);

  const openPicker = (pickerMode: 'date' | 'time') => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: pickerMode,
        is24Hour: false,
        onChange: (event: DateTimePickerEvent, selected?: Date) => {
          if (event.type !== 'set' || !selected) return;
          const merged = new Date(value.getTime());
          if (pickerMode === 'date') {
            merged.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
          } else {
            merged.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
          }
          onChange(merged);
        },
      });
    } else {
      setIosPickerMode((prev) => (prev === pickerMode ? null : pickerMode));
    }
  };

  const handleIosChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (!selected || !iosPickerMode) return;
    const merged = new Date(value.getTime());
    if (iosPickerMode === 'date') {
      merged.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else {
      merged.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    onChange(merged);
  };

  return (
    <View style={styles.wrap}>
      {label && <Text style={[styles.label, { color: palette.inkSecondary }]}>{label}</Text>}
      <View style={styles.row}>
        {(mode === 'datetime' || mode === 'date') && (
          <Pressable
            onPress={() => openPicker('date')}
            style={[
              styles.btn,
              {
                backgroundColor:
                  iosPickerMode === 'date' ? palette.accent : palette.surfaceMuted,
              },
            ]}
          >
            <Ionicons
              name="calendar-outline"
              size={15}
              color={iosPickerMode === 'date' ? palette.accentForeground : palette.ink}
            />
            <Text
              style={[
                styles.btnText,
                { color: iosPickerMode === 'date' ? palette.accentForeground : palette.ink },
              ]}
            >
              {formatShortDate(value.toISOString())}
            </Text>
          </Pressable>
        )}

        {(mode === 'datetime' || mode === 'time') && (
          <Pressable
            onPress={() => openPicker('time')}
            style={[
              styles.btn,
              {
                backgroundColor:
                  iosPickerMode === 'time' ? palette.accent : palette.surfaceMuted,
              },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={15}
              color={iosPickerMode === 'time' ? palette.accentForeground : palette.ink}
            />
            <Text
              style={[
                styles.btnText,
                { color: iosPickerMode === 'time' ? palette.accentForeground : palette.ink },
              ]}
            >
              {formatTime(value.toISOString())}
            </Text>
          </Pressable>
        )}
      </View>

      {Platform.OS === 'ios' && iosPickerMode && (
        <View style={[styles.iosWrap, { backgroundColor: palette.surfaceMuted }]}>
          <DateTimePicker
            value={value}
            mode={iosPickerMode}
            display="spinner"
            themeVariant={palette.mode}
            onChange={handleIosChange}
          />
          <Pressable
            onPress={() => setIosPickerMode(null)}
            style={[styles.doneBtn, { backgroundColor: palette.accent }]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}>
              Done
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 0,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  iosWrap: {
    borderWidth: 0,
    borderRadius: 14,
    padding: 8,
    gap: 6,
  },
  doneBtn: {
    alignSelf: 'flex-end',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
});
