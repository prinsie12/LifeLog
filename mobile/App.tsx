import React from 'react';
import {
  ActivityIndicator,
  Image,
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
import { PixelPulseAlert } from './src/components/PixelPulseAlert';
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

const LIFELOG_MARK_LIGHT = require('./assets/lifelog-mark.png');
const LIFELOG_MARK_DARK = require('./assets/lifelog-mark-dark.png');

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
  const [menuOpen, setMenuOpen] = React.useState(false);
  const lastPrimaryTabRef = React.useRef<MainTabKey>('home');

  React.useEffect(() => {
    if (
      activeTab === 'home' ||
      activeTab === 'timeline' ||
      activeTab === 'pulse' ||
      activeTab === 'vault'
    ) {
      lastPrimaryTabRef.current = activeTab;
    }
  }, [activeTab]);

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

  const isSecondaryScreen =
    activeTab === 'calendar' || activeTab === 'insights' || activeTab === 'settings';

  const SCREEN_TITLES: Record<MainTabKey, string> = {
    home: 'LIFELOG',
    timeline: 'Timeline',
    pulse: 'Life Pulse',
    vault: 'Memory Vault',
    calendar: 'Calendar',
    insights: 'Life Insights',
    settings: 'Settings',
  };

  const renderDockButton = (tab: DockItem) => {
    const active = activeTab === tab.key;
    const showPulseBadge = tab.key === 'pulse' && activeRemindersCount > 0;
    return (
      <Pressable
        key={tab.key}
        onPress={() => setActiveTab(tab.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={[
          styles.dockBtn,
          active && { backgroundColor: palette.surfaceMuted },
        ]}
      >
        <View style={styles.dockIconWrap}>
          <Ionicons
            name={active ? tab.activeIcon : tab.icon}
            size={20}
            color={active ? palette.ink : palette.inkMuted}
          />
          {showPulseBadge && (
            <View
              style={[
                styles.dockDot,
                { backgroundColor: palette.ink },
              ]}
            />
          )}
        </View>
        <Text
          style={[
            styles.dockLabel,
            {
              color: active ? palette.ink : palette.inkMuted,
              fontWeight: active ? '700' : '500',
            },
          ]}
        >
          {tab.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      <GlassBackdrop palette={palette} />
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />

      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Calm, Borderless Top Bar (2 controls only) */}
        <View style={[styles.topHeader, { borderBottomColor: palette.line }]}>
          {isSecondaryScreen ? (
            <Pressable
              onPress={() => setActiveTab(lastPrimaryTabRef.current)}
              hitSlop={10}
              style={styles.brandGroup}
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={22} color={palette.ink} />
              <Text style={[styles.headerPageTitle, { color: palette.ink }]}>
                {SCREEN_TITLES[activeTab]}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setActiveTab('home')}
              style={styles.brandGroup}
              accessibilityLabel="LIFELOG Home"
            >
              <Image
                source={palette.mode === 'dark' ? LIFELOG_MARK_DARK : LIFELOG_MARK_LIGHT}
                style={styles.brandLogoImg}
                resizeMode="contain"
                accessibilityLabel="LIFELOG"
              />
              <Text
                style={[
                  activeTab === 'home' ? styles.brandTitle : styles.headerPageTitle,
                  { color: palette.ink },
                ]}
              >
                {SCREEN_TITLES[activeTab]}
              </Text>
            </Pressable>
          )}

          <View style={styles.topRight}>
            <Pressable
              onPress={() => setNotifOpen(true)}
              hitSlop={8}
              accessibilityLabel="Notifications"
              style={styles.headerActionBtn}
            >
              <Ionicons
                name={unreadNotifs.length > 0 ? 'notifications' : 'notifications-outline'}
                size={21}
                color={palette.ink}
              />
              {unreadNotifs.length > 0 && (
                <View style={[styles.unreadDot, { backgroundColor: palette.accent }]} />
              )}
            </Pressable>

            <Pressable
              onPress={() => setMenuOpen(true)}
              hitSlop={8}
              accessibilityLabel="More pages and settings"
              style={[
                styles.headerActionBtn,
                isSecondaryScreen && { backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Ionicons name="menu-outline" size={23} color={palette.ink} />
            </Pressable>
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

      {/* Workspace Menu Sheet (Calendar, Life Insights, Settings & Appearance) */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.menuSheet,
              {
                backgroundColor: palette.canvas,
                borderColor: palette.line,
                paddingBottom: Math.max(24, insets.bottom + 14),
              },
            ]}
          >
            <View style={[styles.menuHandle, { backgroundColor: palette.lineStrong }]} />

            <View style={styles.menuHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.menuUserName, { color: palette.ink }]}>
                  {state.profile.displayName}
                </Text>
                <Text style={[styles.menuUserMeta, { color: palette.inkMuted }]}>
                  {state.profile.timezone}
                </Text>
              </View>
              <Pressable onPress={() => setMenuOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={palette.inkSecondary} />
              </Pressable>
            </View>

            <View style={styles.menuList}>
              {(
                [
                  {
                    key: 'calendar' as MainTabKey,
                    icon: 'calendar-outline' as const,
                    title: 'Calendar',
                    subtitle: 'Monthly schedule & date overview',
                  },
                  {
                    key: 'insights' as MainTabKey,
                    icon: 'bar-chart-outline' as const,
                    title: 'Life Insights',
                    subtitle: 'Weekly summaries, goals & AI assistant',
                  },
                  {
                    key: 'settings' as MainTabKey,
                    icon: 'settings-outline' as const,
                    title: 'Settings',
                    subtitle: 'Profile, quiet hours, export & privacy',
                  },
                ] as const
              ).map((item) => {
                const selected = activeTab === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      setActiveTab(item.key);
                      setMenuOpen(false);
                    }}
                    style={[
                      styles.menuRow,
                      {
                        borderColor: selected ? palette.accent : palette.line,
                        backgroundColor: selected ? palette.surfaceMuted : palette.surface,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.menuIconWrap,
                        { backgroundColor: palette.surfaceElevated, borderColor: palette.line },
                      ]}
                    >
                      <Ionicons name={item.icon} size={19} color={palette.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.menuRowTitle, { color: palette.ink }]}>
                        {item.title}
                      </Text>
                      <Text style={[styles.menuRowSub, { color: palette.inkMuted }]}>
                        {item.subtitle}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={palette.inkMuted} />
                  </Pressable>
                );
              })}
            </View>

            {/* Clean Appearance Toggle inside Menu */}
            <View style={styles.menuThemeSection}>
              <Text style={[styles.menuThemeLabel, { color: palette.inkMuted }]}>APPEARANCE</Text>
              <View style={[styles.menuThemeSegment, { backgroundColor: palette.surfaceMuted }]}>
                {(
                  [
                    { value: 'light', label: 'Light', icon: 'sunny-outline' },
                    { value: 'dark', label: 'Dark', icon: 'moon-outline' },
                    { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
                  ] as const
                ).map((mode) => {
                  const active = state.settings.theme === mode.value;
                  return (
                    <Pressable
                      key={mode.value}
                      onPress={() => updateSettings({ theme: mode.value })}
                      style={[
                        styles.menuThemeBtn,
                        active && { backgroundColor: palette.surfaceElevated },
                      ]}
                    >
                      <Ionicons
                        name={mode.icon}
                        size={14}
                        color={active ? palette.ink : palette.inkMuted}
                      />
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: active ? '700' : '500',
                          color: active ? palette.ink : palette.inkMuted,
                        }}
                      >
                        {mode.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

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
      <PixelPulseAlert />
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
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandLogoImg: {
    width: 28,
    height: 28,
  },
  brandTitle: { fontSize: 16, fontWeight: '800', letterSpacing: 1.4 },
  headerPageTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 3.5,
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
    left: 16,
    right: 16,
    zIndex: 30,
  },
  floatingDockClip: {
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
  },
  dockBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 20,
    gap: 2,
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
  dockLabel: { fontSize: 10.5, letterSpacing: 0.1 },
  centerCaptureWrap: { paddingHorizontal: 4 },
  centerCaptureOrb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 16,
  },
  menuHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 4,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuUserName: { fontSize: 17, fontWeight: '700' },
  menuUserMeta: { fontFamily: MONO_FONT, fontSize: 11, marginTop: 2 },
  menuList: { gap: 10 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowTitle: { fontSize: 15, fontWeight: '700' },
  menuRowSub: { fontSize: 12, marginTop: 1 },
  menuThemeSection: { gap: 8, paddingTop: 2 },
  menuThemeLabel: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  menuThemeSegment: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 3 },
  menuThemeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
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
