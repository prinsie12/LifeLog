import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { DailyReflectionModal } from './src/components/DailyReflectionModal';
import { EntryDetailModal } from './src/components/EntryDetailModal';
import { GlassBackdrop } from './src/components/GlassBackdrop';
import { QuickCaptureModal } from './src/components/QuickCaptureModal';
import {
  useWorkspace,
  WorkspaceProvider,
  type MainTabKey,
} from './src/context/WorkspaceContext';
import { formatTime } from './src/lib/dates';
import { MONO_FONT } from './src/theme/tokens';
import { AuthOnboardingScreen } from './src/screens/AuthOnboardingScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { InsightsScreen } from './src/screens/InsightsScreen';
import { PulseScreen } from './src/screens/PulseScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TimelineScreen } from './src/screens/TimelineScreen';
import { VaultScreen } from './src/screens/VaultScreen';

interface DockItem {
  key: MainTabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const LEFT_TABS: DockItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'timeline', label: 'Timeline', icon: 'time-outline', activeIcon: 'time' },
];

const RIGHT_TABS: DockItem[] = [
  { key: 'pulse', label: 'Pulse', icon: 'notifications-outline', activeIcon: 'notifications' },
  { key: 'vault', label: 'Vault', icon: 'albums-outline', activeIcon: 'albums' },
];

function LifelogShell() {
  const insets = useSafeAreaInsets();
  const {
    ready,
    state,
    palette,
    activeTab,
    setActiveTab,
    openQuickCapture,
    toastText,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
  } = useWorkspace();

  const [notifOpen, setNotifOpen] = React.useState(false);

  if (!ready) {
    return (
      <View style={[styles.loadingWrap, { backgroundColor: palette.canvas }]}>
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  if (!state.signedIn || !state.onboardingCompleted) {
    return (
      <>
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
        <AuthOnboardingScreen />
      </>
    );
  }

  const unreadNotifs = state.notifications.filter((n) => !n.readAt && !n.dismissedAt);
  const activeRemindersCount = state.reminders.filter(
    (r) => r.status === 'scheduled' || r.status === 'snoozed'
  ).length;

  const toggleLightDark = () => {
    updateSettings({ theme: palette.mode === 'light' ? 'dark' : 'light' });
  };

  const renderDockButton = (tab: DockItem) => {
    const active = activeTab === tab.key;
    const showPulseBadge = tab.key === 'pulse' && activeRemindersCount > 0;
    return (
      <Pressable
        key={tab.key}
        onPress={() => setActiveTab(tab.key)}
        style={[
          styles.dockBtn,
          active && { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.dockIconWrap}>
          <Ionicons
            name={active ? tab.activeIcon : tab.icon}
            size={18}
            color={active ? palette.accentForeground : palette.inkMuted}
          />
          {showPulseBadge && (
            <View
              style={[
                styles.dockDot,
                { backgroundColor: active ? palette.accentForeground : palette.ink },
              ]}
            />
          )}
        </View>
        <Text
          style={[
            styles.dockLabel,
            {
              color: active ? palette.accentForeground : palette.inkMuted,
              fontWeight: active ? '700' : '600',
            },
          ]}
        >
          {tab.label.toUpperCase()}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      <GlassBackdrop palette={palette} />
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />

      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Clean Top Header */}
        <View style={styles.topHeaderOuter}>
          <View
            style={[
              styles.topHeaderGlass,
              {
                borderColor: palette.line,
                backgroundColor: palette.glassFill,
              },
            ]}
          >
            <View style={styles.topHeaderInner}>
              <Pressable onPress={() => setActiveTab('home')} style={styles.brandGroup}>
                <View style={[styles.brandMark, { backgroundColor: palette.accent }]}>
                  <View
                    style={[styles.brandRailDot, { backgroundColor: palette.accentForeground }]}
                  />
                  <View
                    style={[styles.brandRailLine, { backgroundColor: palette.accentForeground }]}
                  />
                </View>
                <View>
                  <Text style={[styles.brandTitle, { color: palette.ink }]}>LIFELOG</Text>
                  <Text style={[styles.brandTagline, { color: palette.inkMuted }]}>
                    PERSONAL INDEX
                  </Text>
                </View>
              </Pressable>

              <View style={styles.topRight}>
                <Pressable
                  onPress={toggleLightDark}
                  accessibilityLabel="Switch light or dark theme"
                  style={[
                    styles.headerIconBtn,
                    { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                  ]}
                >
                  <Ionicons
                    name={palette.mode === 'light' ? 'moon-outline' : 'sunny-outline'}
                    size={15}
                    color={palette.ink}
                  />
                </Pressable>

                <Pressable
                  onPress={() => setActiveTab('calendar')}
                  style={[
                    styles.headerIconBtn,
                    {
                      borderColor: activeTab === 'calendar' ? palette.accent : palette.line,
                      backgroundColor:
                        activeTab === 'calendar' ? palette.accent : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={15}
                    color={activeTab === 'calendar' ? palette.accentForeground : palette.inkSecondary}
                  />
                </Pressable>

                <Pressable
                  onPress={() => setActiveTab('insights')}
                  style={[
                    styles.headerIconBtn,
                    {
                      borderColor: activeTab === 'insights' ? palette.accent : palette.line,
                      backgroundColor:
                        activeTab === 'insights' ? palette.accent : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Ionicons
                    name="bar-chart-outline"
                    size={15}
                    color={activeTab === 'insights' ? palette.accentForeground : palette.inkSecondary}
                  />
                </Pressable>

                <Pressable
                  onPress={() => setNotifOpen(true)}
                  style={[
                    styles.headerIconBtn,
                    { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                  ]}
                >
                  <Ionicons name="notifications-outline" size={15} color={palette.inkSecondary} />
                  {unreadNotifs.length > 0 && (
                    <View style={[styles.unreadDot, { backgroundColor: palette.accent }]} />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => setActiveTab('settings')}
                  style={[
                    styles.headerIconBtn,
                    {
                      borderColor: activeTab === 'settings' ? palette.accent : palette.line,
                      backgroundColor:
                        activeTab === 'settings' ? palette.accent : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Ionicons
                    name="settings-outline"
                    size={15}
                    color={activeTab === 'settings' ? palette.accentForeground : palette.inkSecondary}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Active Screen */}
        <View style={styles.screenArea}>
          {activeTab === 'home' && <HomeScreen />}
          {activeTab === 'timeline' && <TimelineScreen />}
          {activeTab === 'pulse' && <PulseScreen />}
          {activeTab === 'vault' && <VaultScreen />}
          {activeTab === 'calendar' && <CalendarScreen />}
          {activeTab === 'insights' && <InsightsScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </View>
      </SafeAreaView>

      {/* Toast Feedback */}
      {toastText && (
        <View
          style={[
            styles.toast,
            {
              bottom: insets.bottom + 94,
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.lineStrong,
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={16} color={palette.success} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>{toastText}</Text>
        </View>
      )}

      {/* Floating Glass Navigation Bar */}
      <View
        pointerEvents="box-none"
        style={[styles.floatingDockOuter, { bottom: Math.max(14, insets.bottom + 10) }]}
      >
        <View
          style={[
            styles.floatingDockClip,
            {
              backgroundColor: palette.glassNavFill,
              borderColor: palette.lineStrong,
            },
          ]}
        >
          {Platform.OS === 'ios' && (
            <BlurView
              intensity={65}
              tint={palette.blurTint}
              style={StyleSheet.absoluteFill}
            />
          )}
          <View style={styles.dockRow}>
            {LEFT_TABS.map(renderDockButton)}

            {/* Center Solid Inverted Quick Capture Button */}
            <Pressable
              onPress={() => openQuickCapture()}
              accessibilityLabel="Quick Capture"
              style={styles.centerCaptureWrap}
            >
              <View style={[styles.centerCaptureOrb, { backgroundColor: palette.accent }]}>
                <Ionicons name="add" size={24} color={palette.accentForeground} />
              </View>
            </Pressable>

            {RIGHT_TABS.map(renderDockButton)}
          </View>
        </View>
      </View>

      {/* Notification Center Modal */}
      <Modal visible={notifOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.notifModal, { backgroundColor: palette.canvas }]}>
          <View style={[styles.notifHeader, { borderBottomColor: palette.line }]}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: palette.ink }}>
              Notifications
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {unreadNotifs.length > 0 && (
                <Pressable onPress={markAllNotificationsRead}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: palette.accent }}>
                    Mark all read
                  </Text>
                </Pressable>
              )}
              <Pressable onPress={() => setNotifOpen(false)}>
                <Ionicons name="close" size={22} color={palette.inkSecondary} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }}>
            {state.notifications.length === 0 ? (
              <Text
                style={{
                  fontSize: 13,
                  color: palette.inkMuted,
                  textAlign: 'center',
                  marginTop: 32,
                }}
              >
                All caught up. Reminder alerts appear here.
              </Text>
            ) : (
              state.notifications.map((n) => (
                <Pressable
                  key={n.id}
                  onPress={() => markNotificationRead(n.id)}
                  style={[
                    styles.notifCard,
                    {
                      backgroundColor: n.readAt ? palette.surface : palette.accentSoft,
                      borderColor: palette.line,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }}>
                    {n.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: palette.inkSecondary }}>{n.body}</Text>
                  <Text style={{ fontSize: 10, color: palette.inkMuted }}>
                    {formatTime(n.createdAt)}
                  </Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Global Overlays */}
      <QuickCaptureModal />
      <DailyReflectionModal />
      <EntryDetailModal />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <WorkspaceProvider>
        <LifelogShell />
      </WorkspaceProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topHeaderOuter: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 6 },
  topHeaderGlass: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topHeaderInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  brandRailDot: { width: 4, height: 4, borderRadius: 2 },
  brandRailLine: {
    width: 2,
    height: 10,
    borderRadius: 1,
  },
  brandTitle: { fontSize: 13.5, fontWeight: '800', letterSpacing: 1.2 },
  brandTagline: { fontFamily: MONO_FONT, fontSize: 9, fontWeight: '600', letterSpacing: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  screenArea: { flex: 1 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  floatingDockOuter: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 30,
  },
  floatingDockClip: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  dockBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 12,
    gap: 3,
  },
  dockIconWrap: { position: 'relative' },
  dockDot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  dockLabel: { fontFamily: MONO_FONT, fontSize: 8.5, letterSpacing: 0.6 },
  centerCaptureWrap: { paddingHorizontal: 3 },
  centerCaptureOrb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifModal: { flex: 1 },
  notifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    borderBottomWidth: 1,
  },
  notifCard: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
});
