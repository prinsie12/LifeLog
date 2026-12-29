import React from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { VoiceNotePlayer } from '../components/VoiceNotePlayer';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatDurationSeconds } from '../lib/dates';
import { triggerLightHaptic } from '../lib/haptics';
import { ensureNotificationPermission } from '../lib/notifications';
import { MONO_FONT } from '../theme/tokens';
import type {
  EntryAttachmentItem,
  MobileNotificationPermissionStatus,
  ThemePreference,
} from '../types/domain';

const LIFELOG_LOGO_LIGHT = require('../../assets/lifelog_logo.png');
const LIFELOG_LOGO_DARK = require('../../assets/lifelog_logo_dark.png');
const LIFELOG_MARK_LIGHT = require('../../assets/lifelog-mark.png');
const LIFELOG_MARK_DARK = require('../../assets/lifelog-mark-dark.png');

const COMMON_TIMEZONES = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'Asia/Tokyo',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Australia/Sydney',
];

const INTRO_SLIDES = [
  {
    screen: 2 as const,
    icon: 'calendar-outline' as const,
    eyebrow: '01 — LIVING TIMELINE',
    headline: 'Every moment has a place.',
    description: 'Keep your experiences, thoughts, and plans organized.',
  },
  {
    screen: 3 as const,
    icon: 'mic-outline' as const,
    eyebrow: '02 — QUICK CAPTURE',
    headline: 'Capture it before you forget.',
    description: 'Save thoughts, photos, and voice recordings instantly.',
  },
  {
    screen: 4 as const,
    icon: 'notifications-outline' as const,
    eyebrow: '03 — INTELLIGENT ASSISTANT',
    headline: 'Never lose track of what matters.',
    description: 'Get reminders and intelligent assistance when you need them.',
  },
];

const EXAMPLE_TIMELINE_PREVIEW = [
  { horizon: 'Past · Yesterday', time: '08:00 AM', title: 'Morning Workout', note: '5K tempo run' },
  { horizon: 'Present · Today', time: '10:00 AM', title: 'Project Meeting', note: 'Roadmap alignment' },
  { horizon: 'Future · Tomorrow', time: '07:00 PM', title: 'Dinner with Family', note: 'Bring travel photos' },
];

const QUIET_PRESETS = [
  { label: '22:00 – 07:00', start: '22:00', end: '07:00' },
  { label: '23:00 – 07:00', start: '23:00', end: '07:00' },
  { label: '21:00 – 06:00', start: '21:00', end: '06:00' },
];

function detectDeviceTimeZone(): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return detected && detected.trim() ? detected : 'UTC';
  } catch {
    return 'UTC';
  }
}

export function AuthOnboardingScreen() {
  const {
    cloudEnabled,
    state,
    palette,
    authSignIn,
    authSignUp,
    authVerifyEmailOtp,
    authCheckVerification,
    authResendVerification,
    authRequestPasswordReset,
    signInLocal,
    signOutLocal,
    uploadOnboardingAvatar,
    saveOnboardingProgress,
    completeOnboarding,
    createEntry,
    updateSettings,
  } = useWorkspace();

  const isAuthenticatedSetup = state.signedIn && !state.onboardingCompleted;

  // Unauthenticated screens: 1 (Welcome), 2..4 (Intro), 5 (Auth: Create/SignIn), 6 (Verify Email), 7 (Verified Success)
  const [preAuthScreen, setPreAuthScreen] = React.useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [authTab, setAuthTab] = React.useState<'signup' | 'login'>('signup');

  // Authenticated setup screens: 8..16 (resumed from server preferences.onboarding.currentStep)
  const [setupScreen, setSetupScreen] = React.useState<number>(() =>
    Math.max(8, Math.min(16, state.onboardingState?.currentStep ?? 8))
  );

  // Sync setupScreen when cloud workspace hydrates a saved step
  const hydratedStepRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!isAuthenticatedSetup) return;
    const serverStep = state.onboardingState?.currentStep;
    if (typeof serverStep === 'number' && hydratedStepRef.current !== serverStep) {
      hydratedStepRef.current = serverStep;
      setSetupScreen(Math.max(8, Math.min(16, serverStep)));
    }
  }, [isAuthenticatedSetup, state.onboardingState?.currentStep]);

  // Auth form fields (Screens 05–06)
  const [email, setEmail] = React.useState(state.profile.email || '');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = React.useState<string | null>(null);
  const [showVerifiedInterstitial, setShowVerifiedInterstitial] = React.useState(false);

  // Personal setup fields (Screens 08–12)
  const [displayName, setDisplayName] = React.useState(
    state.profile.displayName === 'Personal Workspace' ? '' : state.profile.displayName
  );
  const [avatarStoragePath, setAvatarStoragePath] = React.useState<string | null>(
    state.profile.avatarStoragePath ?? null
  );
  const [avatarPreviewUrl, setAvatarPreviewUrl] = React.useState<string | null>(
    state.profile.avatarPreviewUrl ?? null
  );
  const [timezone, setTimezone] = React.useState(
    state.profile.timezone && state.profile.timezone !== 'UTC'
      ? state.profile.timezone
      : detectDeviceTimeZone()
  );
  const [tzQuery, setTzQuery] = React.useState('');
  const [inAppEnabled, setInAppEnabled] = React.useState(state.settings.inAppNotificationsEnabled);
  const [aiEnabled, setAiEnabled] = React.useState(state.settings.aiEnabled);
  const [quietHours, setQuietHours] = React.useState(state.settings.quietHoursEnabled);
  const [quietStart, setQuietStart] = React.useState(state.settings.quietHoursStart || '22:00');
  const [quietEnd, setQuietEnd] = React.useState(state.settings.quietHoursEnd || '07:00');
  const [permStatus, setPermStatus] = React.useState<MobileNotificationPermissionStatus>(
    state.notificationPermissionStatus ?? 'unknown'
  );

  // First memory capture fields (Screen 15)
  const [memoryMode, setMemoryMode] = React.useState<'choose' | 'text' | 'photo' | 'voice'>('choose');
  const [memoryTitle, setMemoryTitle] = React.useState('');
  const [memoryNote, setMemoryNote] = React.useState('');
  const [memoryAttachment, setMemoryAttachment] = React.useState<
    Omit<EntryAttachmentItem, 'entryId'> | null
  >(null);
  const [savedMemoryTitle, setSavedMemoryTitle] = React.useState<string | null>(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder, 250);

  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const clearFeedback = () => {
    setError(null);
    setNotice(null);
  };

  // --- Stage 2 Auth Handlers ---

  const handleAuthSubmit = async () => {
    clearFeedback();
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (authTab === 'signup') {
      if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError('Password must be at least 10 characters with a letter and a number.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Enter your password to sign in.');
      return;
    }

    if (!cloudEnabled) {
      signInLocal(cleanedEmail, displayName, authTab === 'login');
      return;
    }

    setBusy(true);
    try {
      if (authTab === 'login') {
        const res = await authSignIn(cleanedEmail, password);
        if (!res.ok) setError(res.error ?? 'Sign-in failed.');
      } else {
        const res = await authSignUp(cleanedEmail, password, displayName);
        if (!res.ok) {
          setError(res.error ?? 'Could not create account.');
        } else if (res.needsVerification) {
          setPendingVerifyEmail(cleanedEmail);
          setPassword('');
          setConfirmPassword('');
          setPreAuthScreen(6);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!pendingVerifyEmail || otpCode.trim().length < 6) {
      setError('Enter the 6-digit code from your confirmation email.');
      return;
    }
    clearFeedback();
    setBusy(true);
    try {
      const res = await authVerifyEmailOtp(pendingVerifyEmail, otpCode);
      if (!res.ok) {
        setError(res.error ?? 'Verification code invalid or expired.');
      } else {
        setOtpCode('');
        setShowVerifiedInterstitial(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    clearFeedback();
    setBusy(true);
    try {
      const res = await authCheckVerification();
      if (res.verified) {
        setShowVerifiedInterstitial(true);
      } else {
        setNotice(res.error ?? 'Email is not verified yet.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    const target = (pendingVerifyEmail || email).trim().toLowerCase();
    if (!target || !target.includes('@')) {
      setError('Enter your email address first.');
      return;
    }
    clearFeedback();
    setBusy(true);
    try {
      const res = await authResendVerification(target);
      if (!res.ok) setError(res.error ?? 'Could not resend verification email.');
      else setNotice(`Sent a fresh verification email to ${target}.`);
    } finally {
      setBusy(false);
    }
  };

  // --- Stage 3–6 Setup Handlers ---

  const handlePickAvatar = async () => {
    clearFeedback();
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is needed to choose a profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      const uploaded = await uploadOnboardingAvatar(
        asset.uri,
        asset.mimeType ?? 'image/jpeg',
        asset.fileName ?? 'avatar.jpg'
      );
      setAvatarStoragePath(uploaded.storagePath);
      setAvatarPreviewUrl(uploaded.previewUrl);
      triggerLightHaptic();
    } catch {
      setError('Could not upload profile photo. You can continue without one.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAboutYou = async () => {
    clearFeedback();
    if (!displayName.trim()) {
      setError('Please enter a display name.');
      return;
    }
    setBusy(true);
    try {
      await saveOnboardingProgress({
        stepId: 'about',
        nextStep: 9,
        displayName: displayName.trim(),
        avatarStoragePath,
        avatarPreviewUrl,
      });
      setSetupScreen(9);
    } catch {
      setError('Could not save your profile details. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTimezone = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await saveOnboardingProgress({
        stepId: 'timezone',
        nextStep: 10,
        timezone,
      });
      setSetupScreen(10);
    } catch {
      setError('Could not save your timezone.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAppearance = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await saveOnboardingProgress({
        stepId: 'appearance',
        nextStep: 11,
        theme: state.settings.theme,
      });
      setSetupScreen(11);
    } catch {
      setError('Could not save appearance.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReminders = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await saveOnboardingProgress({
        stepId: 'reminders',
        nextStep: 12,
        inAppNotificationsEnabled: inAppEnabled,
        aiEnabled,
        quietHoursEnabled: quietHours,
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
      });
      setSetupScreen(12);
    } catch {
      setError('Could not save reminder preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handleAllowNotifications = async () => {
    clearFeedback();
    setBusy(true);
    try {
      const granted = await ensureNotificationPermission();
      const nextPerm: MobileNotificationPermissionStatus = granted ? 'granted' : 'denied';
      setPermStatus(nextPerm);
      await saveOnboardingProgress({
        stepId: 'permission',
        nextStep: 13,
        notificationPermissionStatus: nextPerm,
      });
      setSetupScreen(13);
    } catch {
      setError('Could not save notification permission state.');
    } finally {
      setBusy(false);
    }
  };

  const handleSkipPermission = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await saveOnboardingProgress({
        stepId: 'permission',
        nextStep: 13,
        skipped: true,
        notificationPermissionStatus: permStatus,
      });
      setSetupScreen(13);
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceSetup = async (stepId: string, nextStep: number, skipped = false) => {
    clearFeedback();
    setBusy(true);
    try {
      await saveOnboardingProgress({ stepId, nextStep, skipped });
      setSetupScreen(nextStep);
    } finally {
      setBusy(false);
    }
  };

  const handlePickFirstMemoryPhoto = async () => {
    clearFeedback();
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is needed to attach a photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setMemoryAttachment({
      id: `att-${Date.now()}`,
      kind: 'image',
      fileName: asset.fileName ?? `memory-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
      uri: asset.uri,
      createdAt: new Date().toISOString(),
    });
    setMemoryMode('photo');
    triggerLightHaptic();
  };

  const handleToggleVoiceRecord = async () => {
    clearFeedback();
    try {
      if (recorderState.isRecording) {
        await audioRecorder.stop();
        const uri = audioRecorder.uri;
        if (uri) {
          setMemoryAttachment({
            id: `att-${Date.now()}`,
            kind: 'audio',
            fileName: `first-voice-${Date.now()}.m4a`,
            mimeType: 'audio/mp4',
            uri,
            durationSeconds: Math.max(1, Math.round((recorderState.durationMillis ?? 0) / 1000)),
            createdAt: new Date().toISOString(),
          });
        }
        return;
      }

      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError('Microphone permission was denied. You can write a memory or skip.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setMemoryMode('voice');
    } catch {
      setError('Could not record voice note on this device.');
    }
  };

  const handleSaveFirstMemory = async () => {
    clearFeedback();
    const title =
      memoryTitle.trim() ||
      memoryNote.trim().split('\n')[0]?.slice(0, 120) ||
      (memoryAttachment?.fileName ?? '');
    if (!title) {
      setError('Add a title, note, photo, or voice note — or tap Skip for now.');
      return;
    }
    setBusy(true);
    try {
      createEntry({
        type: 'memory',
        title,
        content: memoryNote.trim(),
        startAt: new Date().toISOString(),
        collection: 'First Memories',
        tags: ['first-memory'],
        attachments: memoryAttachment ? [memoryAttachment] : [],
      });
      setSavedMemoryTitle(title);
      await saveOnboardingProgress({ stepId: 'first_memory', nextStep: 16, skipped: false });
      setSetupScreen(16);
    } finally {
      setBusy(false);
    }
  };

  const handleEnterLifelog = () => {
    completeOnboarding({
      displayName: displayName.trim() || state.profile.displayName || 'LIFELOG Member',
      timezone,
      theme: state.settings.theme,
      inAppNotificationsEnabled: inAppEnabled,
      aiEnabled,
      quietHoursEnabled: quietHours,
      quietHoursStart: quietStart,
      quietHoursEnd: quietEnd,
      avatarStoragePath,
      notificationPermissionStatus: permStatus,
    });
  };

  const timezoneChoices = React.useMemo(() => {
    const all = Array.from(new Set([detectDeviceTimeZone(), timezone, ...COMMON_TIMEZONES]));
    const q = tzQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((tz) => tz.toLowerCase().includes(q));
  }, [timezone, tzQuery]);

  // Determine active logical screen (1..16)
  const activeScreen: number = showVerifiedInterstitial
    ? 7
    : isAuthenticatedSetup
      ? setupScreen
      : preAuthScreen;

  const setupProgressPct = isAuthenticatedSetup
    ? Math.round(((Math.max(8, Math.min(16, setupScreen)) - 7) / 9) * 100)
    : 0;

  const canGoBack =
    (activeScreen >= 2 && activeScreen <= 6) ||
    (isAuthenticatedSetup && !showVerifiedInterstitial && activeScreen >= 9 && activeScreen <= 15);

  const handleTopBack = () => {
    clearFeedback();
    if (activeScreen >= 2 && activeScreen <= 4) {
      setPreAuthScreen((activeScreen - 1) as 1 | 2 | 3);
      return;
    }
    if (activeScreen === 5) {
      setPreAuthScreen(1);
      return;
    }
    if (activeScreen === 6) {
      setPreAuthScreen(5);
      return;
    }
    if (isAuthenticatedSetup && activeScreen > 8 && activeScreen <= 15) {
      setSetupScreen(activeScreen - 1);
    }
  };

  const renderThemeToggle = () => (
    <View
      style={[
        styles.themePill,
        { backgroundColor: palette.surfaceMuted, borderColor: palette.line },
      ]}
    >
      {(['light', 'dark', 'system'] as ThemePreference[]).map((mode) => {
        const active = state.settings.theme === mode;
        return (
          <Pressable
            key={mode}
            onPress={() => updateSettings({ theme: mode })}
            accessibilityLabel={`Switch theme to ${mode}`}
            style={[styles.themeBtn, active && { backgroundColor: palette.accent }]}
          >
            <Ionicons
              name={
                mode === 'light'
                  ? 'sunny'
                  : mode === 'dark'
                    ? 'moon'
                    : 'phone-portrait-outline'
              }
              size={14}
              color={active ? palette.accentForeground : palette.inkMuted}
            />
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <GlassBackdrop palette={palette} />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Minimal Full-Screen Top Chrome */}
          <View style={styles.topBar}>
            <View style={styles.topBarLeft}>
              {canGoBack ? (
                <Pressable
                  onPress={handleTopBack}
                  hitSlop={12}
                  accessibilityLabel="Go back"
                  style={[
                    styles.iconCircleBtn,
                    { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                  ]}
                >
                  <Ionicons name="arrow-back" size={18} color={palette.ink} />
                </Pressable>
              ) : isAuthenticatedSetup && !showVerifiedInterstitial ? (
                <Text style={[styles.stepCounter, { color: palette.inkMuted }]}>
                  STEP {Math.max(1, setupScreen - 7)} OF 9
                </Text>
              ) : (
                <View style={styles.topSpacer} />
              )}
            </View>

            <View style={styles.topBarCenter}>
              {isAuthenticatedSetup && !showVerifiedInterstitial && canGoBack && (
                <Text style={[styles.stepCounter, { color: palette.inkMuted }]}>
                  STEP {Math.max(1, setupScreen - 7)} OF 9
                </Text>
              )}
            </View>

            <View style={styles.topBarRight}>
              {activeScreen >= 2 && activeScreen <= 4 ? (
                <Pressable
                  onPress={() => {
                    clearFeedback();
                    setAuthTab('signup');
                    setPreAuthScreen(5);
                  }}
                  hitSlop={10}
                >
                  <Text style={[styles.topActionText, { color: palette.inkSecondary }]}>Skip</Text>
                </Pressable>
              ) : isAuthenticatedSetup && !showVerifiedInterstitial ? (
                <Pressable onPress={signOutLocal} hitSlop={10}>
                  <Text style={[styles.topActionText, { color: palette.inkSecondary }]}>
                    Sign out
                  </Text>
                </Pressable>
              ) : activeScreen === 1 || activeScreen === 5 || activeScreen === 6 ? (
                renderThemeToggle()
              ) : (
                <View style={styles.topSpacer} />
              )}
            </View>
          </View>

          {isAuthenticatedSetup && !showVerifiedInterstitial && (
            <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: palette.accent, width: `${setupProgressPct}%` },
                ]}
              />
            </View>
          )}

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {error && (
              <View
                style={[
                  styles.alertBox,
                  { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
                ]}
              >
                <Text style={[styles.alertText, { color: palette.danger }]}>{error}</Text>
              </View>
            )}

            {notice && (
              <View
                style={[
                  styles.alertBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.lineStrong },
                ]}
              >
                <Text style={[styles.alertText, { color: palette.ink }]}>{notice}</Text>
              </View>
            )}

            {/* ==================== SCREEN 01: WELCOME ==================== */}
            {activeScreen === 1 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.heroStage}>
                  <Image
                    source={palette.mode === 'dark' ? LIFELOG_LOGO_DARK : LIFELOG_LOGO_LIGHT}
                    style={styles.welcomeLogo}
                    resizeMode="contain"
                    accessibilityLabel="LIFELOG"
                  />
                  <Text style={[styles.heroTitle, { color: palette.ink }]}>
                    Your life, remembered.
                  </Text>
                  <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                    A personal space for everything that matters.
                  </Text>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => {
                      clearFeedback();
                      setPreAuthScreen(2);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      Get Started
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      clearFeedback();
                      setAuthTab('login');
                      setPreAuthScreen(5);
                    }}
                    style={[styles.ghostBtn, { borderColor: palette.line }]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>Sign In</Text>
                  </Pressable>

                  {!cloudEnabled && (
                    <Pressable
                      onPress={() => signInLocal('preview@lifelog.app', 'Alex', true)}
                      style={styles.textLinkBtn}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '600', color: palette.inkMuted }}>
                        Skip to local UI preview →
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            {/* ==================== SCREENS 02–04: INTRO SLIDES ==================== */}
            {activeScreen >= 2 && activeScreen <= 4 && (() => {
              const slide = INTRO_SLIDES[activeScreen - 2]!;
              return (
                <View style={styles.fullScreenStep}>
                  <View style={styles.heroStage}>
                    <View
                      style={[
                        styles.introVisualFrame,
                        { borderColor: palette.line, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      {activeScreen === 2 && (
                        <View style={styles.visualTimeline}>
                          <Ionicons name="calendar-outline" size={44} color={palette.ink} />
                          <View style={styles.visualBars}>
                            <View style={[styles.visualBarLg, { backgroundColor: palette.ink }]} />
                            <View style={[styles.visualBarSm, { backgroundColor: palette.inkMuted }]} />
                          </View>
                        </View>
                      )}
                      {activeScreen === 3 && (
                        <View style={styles.visualCaptureRow}>
                          {(
                            [
                              { icon: 'document-text-outline', label: 'Text' },
                              { icon: 'image-outline', label: 'Photo' },
                              { icon: 'mic-outline', label: 'Voice' },
                            ] as const
                          ).map((item) => (
                            <View
                              key={item.label}
                              style={[
                                styles.visualCaptureTile,
                                {
                                  borderColor: palette.lineStrong,
                                  backgroundColor: palette.surfaceElevated,
                                },
                              ]}
                            >
                              <Ionicons name={item.icon} size={22} color={palette.ink} />
                              <Text style={[styles.visualCaptureLabel, { color: palette.inkMuted }]}>
                                {item.label}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                      {activeScreen === 4 && (
                        <View style={styles.visualTimeline}>
                          <Ionicons name="notifications-outline" size={44} color={palette.ink} />
                          <View
                            style={[
                              styles.visualPromptPill,
                              {
                                borderColor: palette.lineStrong,
                                backgroundColor: palette.surfaceElevated,
                              },
                            ]}
                          >
                            <Text style={[styles.visualPromptText, { color: palette.ink }]}>
                              LIFE PULSE · Approval-gated AI
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>

                    <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>
                      {slide.eyebrow}
                    </Text>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      {slide.headline}
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      {slide.description}
                    </Text>
                  </View>

                  <View style={styles.introFooterRow}>
                    <View style={styles.dotsRow}>
                      {INTRO_SLIDES.map((s) => {
                        const active = s.screen === activeScreen;
                        return (
                          <Pressable
                            key={s.screen}
                            onPress={() => setPreAuthScreen(s.screen)}
                            hitSlop={8}
                            style={[
                              styles.dot,
                              {
                                width: active ? 26 : 8,
                                backgroundColor: active ? palette.accent : palette.lineStrong,
                              },
                            ]}
                          />
                        );
                      })}
                    </View>

                    <Pressable
                      onPress={() => {
                        if (activeScreen < 4) {
                          setPreAuthScreen((activeScreen + 1) as 3 | 4);
                        } else {
                          setAuthTab('signup');
                          setPreAuthScreen(5);
                        }
                      }}
                      style={[styles.introNextBtn, { backgroundColor: palette.accent }]}
                    >
                      <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                        {activeScreen < 4 ? 'Next' : 'Continue'}
                      </Text>
                      <Ionicons name="arrow-forward" size={17} color={palette.accentForeground} />
                    </Pressable>
                  </View>
                </View>
              );
            })()}

            {/* ==================== SCREEN 05: CREATE ACCOUNT / SIGN IN ==================== */}
            {activeScreen === 5 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.authMarkHeader}>
                    <Image
                      source={palette.mode === 'dark' ? LIFELOG_MARK_DARK : LIFELOG_MARK_LIGHT}
                      style={styles.authMarkImg}
                      resizeMode="contain"
                      accessibilityLabel="LIFELOG"
                    />
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      {authTab === 'signup' ? 'Create your account.' : 'Sign in to LIFELOG.'}
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      {authTab === 'signup'
                        ? 'Start your LIFELOG journey.'
                        : 'Access your private timeline and memories.'}
                    </Text>
                  </View>

                  <View style={[styles.segment, { backgroundColor: palette.surfaceMuted }]}>
                    <Pressable
                      onPress={() => {
                        setAuthTab('signup');
                        clearFeedback();
                      }}
                      style={[
                        styles.segmentBtn,
                        authTab === 'signup' && { backgroundColor: palette.surfaceElevated },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          { color: authTab === 'signup' ? palette.ink : palette.inkMuted },
                        ]}
                      >
                        Create Account
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setAuthTab('login');
                        clearFeedback();
                      }}
                      style={[
                        styles.segmentBtn,
                        authTab === 'login' && { backgroundColor: palette.surfaceElevated },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          { color: authTab === 'login' ? palette.ink : palette.inkMuted },
                        ]}
                      >
                        Sign In
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.ink }]}>Email address</Text>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="you@example.com"
                      placeholderTextColor={palette.inkMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.line,
                          color: palette.ink,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.ink }]}>Password</Text>
                    <View style={styles.passwordWrap}>
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        placeholder={
                          authTab === 'signup'
                            ? 'At least 10 chars with letter & number'
                            : 'Enter password'
                        }
                        placeholderTextColor={palette.inkMuted}
                        style={[
                          styles.input,
                          styles.passwordInput,
                          {
                            backgroundColor: palette.surfaceElevated,
                            borderColor: palette.line,
                            color: palette.ink,
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => setShowPassword((v) => !v)}
                        accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                        style={styles.eyeBtn}
                      >
                        <Ionicons
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={19}
                          color={palette.inkMuted}
                        />
                      </Pressable>
                    </View>
                  </View>

                  {authTab === 'signup' && (
                    <View style={styles.field}>
                      <Text style={[styles.label, { color: palette.ink }]}>Confirm password</Text>
                      <View style={styles.passwordWrap}>
                        <TextInput
                          value={confirmPassword}
                          onChangeText={setConfirmPassword}
                          secureTextEntry={!showConfirmPassword}
                          placeholder="Re-enter password"
                          placeholderTextColor={palette.inkMuted}
                          style={[
                            styles.input,
                            styles.passwordInput,
                            {
                              backgroundColor: palette.surfaceElevated,
                              borderColor: palette.line,
                              color: palette.ink,
                            },
                          ]}
                        />
                        <Pressable
                          onPress={() => setShowConfirmPassword((v) => !v)}
                          accessibilityLabel={
                            showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                          }
                          style={styles.eyeBtn}
                        >
                          <Ionicons
                            name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                            size={19}
                            color={palette.inkMuted}
                          />
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {cloudEnabled && authTab === 'login' && (
                    <Pressable
                      disabled={busy}
                      onPress={async () => {
                        clearFeedback();
                        setBusy(true);
                        const res = await authRequestPasswordReset(email);
                        setBusy(false);
                        if (!res.ok) setError(res.error ?? 'Could not send recovery email.');
                        else setNotice(`Recovery link sent to ${email.trim().toLowerCase()}.`);
                      }}
                      style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '600', color: palette.inkSecondary }}>
                        Forgot password? Send recovery link
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleAuthSubmit()}
                    disabled={busy}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: palette.accent, opacity: busy ? 0.65 : 1 },
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy
                        ? 'Connecting...'
                        : authTab === 'signup'
                          ? 'Create Account'
                          : 'Sign In'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setAuthTab(authTab === 'signup' ? 'login' : 'signup');
                      clearFeedback();
                    }}
                    style={styles.textLinkBtn}
                  >
                    <Text style={{ fontSize: 13.5, color: palette.inkSecondary }}>
                      {authTab === 'signup'
                        ? 'Already have an account? '
                        : "Don't have an account? "}
                      <Text style={{ fontWeight: '700', color: palette.ink }}>
                        {authTab === 'signup' ? 'Sign In' : 'Create Account'}
                      </Text>
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 06: EMAIL VERIFICATION ==================== */}
            {activeScreen === 6 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.heroStage}>
                  <View
                    style={[
                      styles.emblemCircleLg,
                      { borderColor: palette.lineStrong, backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Ionicons name="mail-outline" size={34} color={palette.ink} />
                  </View>
                  <Text style={[styles.heroTitle, { color: palette.ink }]}>
                    Verify your email.
                  </Text>
                  <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                    We&apos;ve sent a verification link to your email address.
                  </Text>

                  {pendingVerifyEmail && (
                    <View
                      style={[
                        styles.emailPill,
                        { backgroundColor: palette.surfaceMuted, borderColor: palette.line },
                      ]}
                    >
                      <Text style={{ fontFamily: MONO_FONT, fontSize: 12.5, color: palette.ink }}>
                        {pendingVerifyEmail}
                      </Text>
                    </View>
                  )}

                  <View style={{ width: '100%', marginTop: 12 }}>
                    <TextInput
                      value={otpCode}
                      onChangeText={setOtpCode}
                      keyboardType="number-pad"
                      maxLength={8}
                      placeholder="Optional 6-digit verification code"
                      placeholderTextColor={palette.inkMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.line,
                          color: palette.ink,
                          fontFamily: MONO_FONT,
                          textAlign: 'center',
                        },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.bottomActions}>
                  {otpCode.trim().length >= 6 && (
                    <Pressable
                      onPress={() => void handleVerifyOtp()}
                      disabled={busy}
                      style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                    >
                      <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                        Verify Code
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => void handleCheckVerified()}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy ? 'Checking...' : "I've verified my email"}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleResendVerification()}
                    disabled={busy}
                    style={[
                      styles.secondaryBtn,
                      { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                      Resend Email
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setAuthTab('login');
                      setPreAuthScreen(5);
                    }}
                    style={styles.textLinkBtn}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '600', color: palette.inkSecondary }}>
                      Return to Sign In
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 07: VERIFICATION SUCCESS ==================== */}
            {activeScreen === 7 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.heroStage}>
                  <View style={[styles.welcomeCircle, { backgroundColor: palette.accent }]}>
                    <Ionicons name="checkmark" size={42} color={palette.accentForeground} />
                  </View>
                  <Text style={[styles.heroTitle, { color: palette.ink }]}>
                    Email verified!
                  </Text>
                  <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                    Your account is now ready to set up.
                  </Text>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => {
                      setShowVerifiedInterstitial(false);
                      setSetupScreen(8);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      Continue
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 08: ABOUT YOU ==================== */}
            {activeScreen === 8 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <Pressable onPress={() => void handlePickAvatar()} style={styles.avatarWrap}>
                      {avatarPreviewUrl ? (
                        <Image source={{ uri: avatarPreviewUrl }} style={styles.avatarImg} />
                      ) : (
                        <View
                          style={[
                            styles.emblemCircleLg,
                            { borderColor: palette.lineStrong, backgroundColor: palette.surfaceMuted },
                          ]}
                        >
                          <Ionicons name="person-outline" size={34} color={palette.ink} />
                        </View>
                      )}
                      <View
                        style={[
                          styles.avatarBadge,
                          { backgroundColor: palette.accent, borderColor: palette.canvas },
                        ]}
                      >
                        <Ionicons name="camera" size={13} color={palette.accentForeground} />
                      </View>
                    </Pressable>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>About you.</Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      Let&apos;s personalize your experience.
                    </Text>
                  </View>

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.ink }]}>Display Name</Text>
                    <TextInput
                      value={displayName}
                      onChangeText={setDisplayName}
                      placeholder="How LIFELOG should greet you"
                      placeholderTextColor={palette.inkMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.line,
                          color: palette.ink,
                        },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleSaveAboutYou()}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy ? 'Saving...' : 'Continue'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 09: TIMEZONE ==================== */}
            {activeScreen === 9 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <View
                      style={[
                        styles.emblemCircleLg,
                        { borderColor: palette.lineStrong, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Ionicons name="globe-outline" size={34} color={palette.ink} />
                    </View>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      Your timezone.
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      For accurate reminders and timeline entries.
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.summaryRow,
                      { borderColor: palette.line, backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>SELECTED</Text>
                      <Text
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 13.5,
                          fontWeight: '700',
                          color: palette.ink,
                        }}
                      >
                        {timezone}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setTimezone(detectDeviceTimeZone())}
                      style={[
                        styles.chip,
                        { borderColor: palette.lineStrong, backgroundColor: palette.surfaceElevated },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: palette.ink }]}>Detect</Text>
                    </Pressable>
                  </View>

                  <TextInput
                    value={tzQuery}
                    onChangeText={setTzQuery}
                    placeholder="Filter e.g. Asia/Manila, Tokyo..."
                    placeholderTextColor={palette.inkMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.line,
                        color: palette.ink,
                      },
                    ]}
                  />

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {timezoneChoices.map((tz) => {
                      const active = timezone === tz;
                      return (
                        <Pressable
                          key={tz}
                          onPress={() => setTimezone(tz)}
                          style={[
                            styles.chip,
                            {
                              borderColor: active ? palette.accent : palette.line,
                              backgroundColor: active ? palette.accent : palette.surfaceElevated,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? palette.accentForeground : palette.inkSecondary },
                            ]}
                          >
                            {tz}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleSaveTimezone()}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy ? 'Saving...' : 'Continue'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 10: APPEARANCE ==================== */}
            {activeScreen === 10 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <View
                      style={[
                        styles.emblemCircleLg,
                        { borderColor: palette.lineStrong, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Ionicons name="moon-outline" size={32} color={palette.ink} />
                    </View>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      Choose your appearance.
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      Pick a theme that suits you.
                    </Text>
                  </View>

                  <View style={{ gap: 10 }}>
                    {(
                      [
                        { value: 'light', label: 'Light', icon: 'sunny-outline' },
                        { value: 'dark', label: 'Dark', icon: 'moon-outline' },
                        { value: 'system', label: 'System Default', icon: 'phone-portrait-outline' },
                      ] as const
                    ).map((opt) => {
                      const selected = state.settings.theme === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateSettings({ theme: opt.value })}
                          style={[
                            styles.optionRow,
                            {
                              borderColor: selected ? palette.accent : palette.line,
                              backgroundColor: selected
                                ? palette.surfaceMuted
                                : palette.surfaceElevated,
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                            <Ionicons name={opt.icon} size={20} color={palette.ink} />
                            <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}>
                              {opt.label}
                            </Text>
                          </View>
                          <Ionicons
                            name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                            size={22}
                            color={selected ? palette.accent : palette.inkMuted}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleSaveAppearance()}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy ? 'Saving...' : 'Continue'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 11: REMINDER PREFERENCES ==================== */}
            {activeScreen === 11 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <View
                      style={[
                        styles.emblemCircleLg,
                        { borderColor: palette.lineStrong, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Ionicons name="notifications-outline" size={32} color={palette.ink} />
                    </View>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      Set up your reminders.
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      Never miss what matters.
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.toggleGroup,
                      { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                    ]}
                  >
                    <View style={[styles.toggleRow, { borderBottomColor: palette.line, borderBottomWidth: 1 }]}>
                      <View style={styles.flex}>
                        <Text style={[styles.toggleTitle, { color: palette.ink }]}>
                          Scheduled Reminders
                        </Text>
                        <Text style={[styles.toggleSub, { color: palette.inkMuted }]}>
                          Events, tasks, and LIFE PULSE alerts
                        </Text>
                      </View>
                      <Switch
                        value={inAppEnabled}
                        onValueChange={setInAppEnabled}
                        trackColor={{ false: palette.lineStrong, true: palette.accent }}
                        thumbColor={palette.accentForeground}
                      />
                    </View>

                    <View style={[styles.toggleRow, { borderBottomColor: palette.line, borderBottomWidth: 1 }]}>
                      <View style={styles.flex}>
                        <Text style={[styles.toggleTitle, { color: palette.ink }]}>
                          AI Contextual Reminders
                        </Text>
                        <Text style={[styles.toggleSub, { color: palette.inkMuted }]}>
                          Optional approval-gated suggestions
                        </Text>
                      </View>
                      <Switch
                        value={aiEnabled}
                        onValueChange={setAiEnabled}
                        trackColor={{ false: palette.lineStrong, true: palette.accent }}
                        thumbColor={palette.accentForeground}
                      />
                    </View>

                    <View style={styles.toggleRow}>
                      <View style={styles.flex}>
                        <Text style={[styles.toggleTitle, { color: palette.ink }]}>Quiet Hours</Text>
                        <Text style={[styles.toggleSub, { color: palette.inkMuted }]}>
                          Pause notifications overnight ({quietStart} – {quietEnd})
                        </Text>
                      </View>
                      <Switch
                        value={quietHours}
                        onValueChange={setQuietHours}
                        trackColor={{ false: palette.lineStrong, true: palette.accent }}
                        thumbColor={palette.accentForeground}
                      />
                    </View>
                  </View>

                  {quietHours && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipRow}
                    >
                      {QUIET_PRESETS.map((p) => {
                        const active = quietStart === p.start && quietEnd === p.end;
                        return (
                          <Pressable
                            key={p.label}
                            onPress={() => {
                              setQuietStart(p.start);
                              setQuietEnd(p.end);
                            }}
                            style={[
                              styles.chip,
                              {
                                borderColor: active ? palette.accent : palette.line,
                                backgroundColor: active ? palette.accent : palette.surfaceElevated,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                { color: active ? palette.accentForeground : palette.inkSecondary },
                              ]}
                            >
                              {p.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleSaveReminders()}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy ? 'Saving...' : 'Continue'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 12: NOTIFICATION PERMISSION ==================== */}
            {activeScreen === 12 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.heroStage}>
                  <View
                    style={[
                      styles.emblemCircleLg,
                      { borderColor: palette.lineStrong, backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Ionicons name="phone-portrait-outline" size={34} color={palette.ink} />
                  </View>
                  <Text style={[styles.heroTitle, { color: palette.ink }]}>
                    Allow Notifications?
                  </Text>
                  <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                    Get timely reminders and important updates. Device permission is stored
                    separately from your reminder settings.
                  </Text>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleAllowNotifications()}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {busy ? 'Requesting...' : 'Allow'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleSkipPermission()}
                    disabled={busy}
                    style={styles.textLinkBtn}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '700', color: palette.inkSecondary }}>
                      Skip for now
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 13: YOUR TIMELINE INTRO ==================== */}
            {activeScreen === 13 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>
                      EXAMPLE PREVIEW · NOT SAVED
                    </Text>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      Your timeline.
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      See your past, present, and future in one place.
                    </Text>
                  </View>

                  <View style={{ gap: 10 }}>
                    {EXAMPLE_TIMELINE_PREVIEW.map((item) => (
                      <View
                        key={item.title}
                        style={[
                          styles.previewCard,
                          { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                        ]}
                      >
                        <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, color: palette.inkMuted }}>
                          {item.horizon} · {item.time}
                        </Text>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}>
                          {item.title}
                        </Text>
                        <Text style={{ fontSize: 13, color: palette.inkSecondary }}>{item.note}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleAdvanceSetup('intro_timeline', 14, false)}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      Continue
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleAdvanceSetup('intro_timeline', 15, true)}
                    style={styles.textLinkBtn}
                  >
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.inkSecondary }}>
                      Skip tour
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 14: QUICK CAPTURE INTRO ==================== */}
            {activeScreen === 14 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      Quick Capture.
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      Save anything, anytime with one tap.
                    </Text>
                  </View>

                  <View style={{ gap: 10 }}>
                    {(
                      [
                        { icon: 'document-text-outline', title: 'Text', desc: 'Notes, plans, tags, and drafts' },
                        { icon: 'image-outline', title: 'Photo', desc: 'Private images with signed URLs' },
                        { icon: 'mic-outline', title: 'Voice', desc: 'Original audio preserved privately' },
                      ] as const
                    ).map((row) => (
                      <View
                        key={row.title}
                        style={[
                          styles.previewCard,
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 14,
                            borderColor: palette.line,
                            backgroundColor: palette.surfaceElevated,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.featureIconBadge,
                            { backgroundColor: palette.surfaceMuted, borderColor: palette.line },
                          ]}
                        >
                          <Ionicons name={row.icon} size={20} color={palette.ink} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}>
                            {row.title}
                          </Text>
                          <Text style={{ fontSize: 13, color: palette.inkSecondary }}>{row.desc}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={() => void handleAdvanceSetup('intro_capture', 15, false)}
                    disabled={busy}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      Continue
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 15: FIRST MEMORY (REAL OPTIONAL CAPTURE) ==================== */}
            {activeScreen === 15 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.formStage}>
                  <View style={styles.centerHeader}>
                    <Text style={[styles.heroTitle, { color: palette.ink }]}>
                      What would you like LIFELOG to remember?
                    </Text>
                    <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                      Add your first memory (optional).
                    </Text>
                  </View>

                  {memoryMode === 'choose' ? (
                    <View style={{ gap: 10 }}>
                      <Pressable
                        onPress={() => setMemoryMode('text')}
                        style={[
                          styles.optionRow,
                          { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <Ionicons name="create-outline" size={20} color={palette.ink} />
                          <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}>
                            Write something
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={palette.inkMuted} />
                      </Pressable>

                      <Pressable
                        onPress={() => void handlePickFirstMemoryPhoto()}
                        style={[
                          styles.optionRow,
                          { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <Ionicons name="image-outline" size={20} color={palette.ink} />
                          <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}>
                            Add a photo
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={palette.inkMuted} />
                      </Pressable>

                      <Pressable
                        onPress={() => void handleToggleVoiceRecord()}
                        style={[
                          styles.optionRow,
                          { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <Ionicons name="mic-outline" size={20} color={palette.ink} />
                          <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}>
                            Record a voice note
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={palette.inkMuted} />
                      </Pressable>
                    </View>
                  ) : (
                    <View style={{ gap: 12 }}>
                      {recorderState.isRecording && (
                        <Pressable
                          onPress={() => void handleToggleVoiceRecord()}
                          style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                        >
                          <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                            Stop recording (
                            {formatDurationSeconds(Math.round((recorderState.durationMillis ?? 0) / 1000))}
                            )
                          </Text>
                        </Pressable>
                      )}

                      {memoryAttachment?.kind === 'image' && (
                        <Image source={{ uri: memoryAttachment.uri }} style={styles.memoryPhoto} />
                      )}

                      {memoryAttachment?.kind === 'audio' && (
                        <VoiceNotePlayer
                          uri={memoryAttachment.uri}
                          fileName={memoryAttachment.fileName}
                          durationSeconds={memoryAttachment.durationSeconds}
                          palette={palette}
                        />
                      )}

                      <TextInput
                        value={memoryTitle}
                        onChangeText={setMemoryTitle}
                        placeholder="Memory title"
                        placeholderTextColor={palette.inkMuted}
                        style={[
                          styles.input,
                          {
                            backgroundColor: palette.surfaceElevated,
                            borderColor: palette.line,
                            color: palette.ink,
                          },
                        ]}
                      />
                      <TextInput
                        value={memoryNote}
                        onChangeText={setMemoryNote}
                        multiline
                        placeholder="Write your note..."
                        placeholderTextColor={palette.inkMuted}
                        style={[
                          styles.input,
                          {
                            minHeight: 96,
                            textAlignVertical: 'top',
                            backgroundColor: palette.surfaceElevated,
                            borderColor: palette.line,
                            color: palette.ink,
                          },
                        ]}
                      />

                      <Pressable
                        onPress={() => {
                          setMemoryMode('choose');
                          setMemoryAttachment(null);
                        }}
                        style={{ alignSelf: 'center', paddingVertical: 4 }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '600', color: palette.inkMuted }}>
                          Choose another capture method
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                <View style={styles.bottomActions}>
                  {memoryMode !== 'choose' && (
                    <Pressable
                      onPress={() => void handleSaveFirstMemory()}
                      disabled={busy || recorderState.isRecording}
                      style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                    >
                      {busy ? (
                        <ActivityIndicator color={palette.accentForeground} />
                      ) : (
                        <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                          Save first memory &amp; continue
                        </Text>
                      )}
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => void handleAdvanceSetup('first_memory', 16, true)}
                    disabled={busy || recorderState.isRecording}
                    style={styles.textLinkBtn}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '700', color: palette.inkSecondary }}>
                      Skip for now
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ==================== SCREEN 16: ONBOARDING COMPLETE ==================== */}
            {activeScreen === 16 && (
              <View style={styles.fullScreenStep}>
                <View style={styles.heroStage}>
                  <View style={[styles.welcomeCircle, { backgroundColor: palette.accent }]}>
                    <Ionicons name="checkmark" size={42} color={palette.accentForeground} />
                  </View>
                  <Text style={[styles.heroTitle, { color: palette.ink }]}>
                    Welcome to LIFELOG!
                  </Text>
                  <Text style={[styles.heroSub, { color: palette.inkSecondary }]}>
                    Your personal space is ready.
                  </Text>

                  <View
                    style={[
                      styles.previewCard,
                      {
                        width: '100%',
                        marginTop: 14,
                        gap: 8,
                        borderColor: palette.line,
                        backgroundColor: palette.surfaceElevated,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13, color: palette.inkSecondary }}>
                      Profile:{' '}
                      <Text style={{ fontWeight: '700', color: palette.ink }}>
                        {displayName || state.profile.displayName}
                      </Text>
                    </Text>
                    <Text style={{ fontSize: 13, color: palette.inkSecondary }}>
                      Timezone:{' '}
                      <Text style={{ fontFamily: MONO_FONT, color: palette.ink }}>{timezone}</Text>
                    </Text>
                    <Text style={{ fontSize: 13, color: palette.inkSecondary }}>
                      Theme:{' '}
                      <Text style={{ fontWeight: '700', color: palette.ink }}>
                        {state.settings.theme}
                      </Text>
                    </Text>
                    {savedMemoryTitle && (
                      <Text style={{ fontSize: 13, color: palette.inkSecondary }}>
                        First memory:{' '}
                        <Text style={{ fontWeight: '700', color: palette.ink }}>
                          {savedMemoryTitle}
                        </Text>
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.bottomActions}>
                  <Pressable
                    onPress={handleEnterLifelog}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      Enter LIFELOG →
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
    minHeight: 52,
  },
  topBarLeft: { minWidth: 80, alignItems: 'flex-start' },
  topBarCenter: { flex: 1, alignItems: 'center' },
  topBarRight: { minWidth: 80, alignItems: 'flex-end' },
  topSpacer: { width: 36, height: 36 },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCounter: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  topActionText: { fontSize: 14, fontWeight: '700' },
  themePill: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  themeBtn: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 },
  progressTrack: { height: 3, width: '100%', overflow: 'hidden' },
  progressFill: { height: '100%' },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
  },
  fullScreenStep: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 24,
  },
  heroStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  formStage: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 8,
  },
  bottomActions: {
    width: '100%',
    gap: 10,
    paddingTop: 8,
  },
  alertBox: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  alertText: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  welcomeCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  welcomeLogo: {
    width: 224,
    height: 162,
    marginBottom: 14,
  },
  emblemCircleLg: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  introVisualFrame: {
    width: '100%',
    maxWidth: 280,
    minHeight: 156,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    marginBottom: 10,
  },
  visualTimeline: { alignItems: 'center', gap: 14 },
  visualBars: { alignItems: 'center', gap: 6 },
  visualBarLg: { width: 120, height: 6, borderRadius: 3 },
  visualBarSm: { width: 76, height: 5, borderRadius: 2.5, opacity: 0.45 },
  visualCaptureRow: { flexDirection: 'row', gap: 10 },
  visualCaptureTile: {
    width: 72,
    height: 78,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  visualCaptureLabel: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700' },
  visualPromptPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  visualPromptText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700' },
  introFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  introNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  centerHeader: { alignItems: 'center', gap: 8, marginBottom: 8 },
  authMarkHeader: { alignItems: 'center', gap: 8, marginBottom: 8 },
  authMarkImg: { width: 64, height: 64, marginBottom: 4 },
  screenHeaderLeft: { gap: 6, marginBottom: 6 },
  screenTitleLeft: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  screenSubLeft: { fontSize: 14.5, lineHeight: 21 },
  avatarWrap: {
    position: 'relative',
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  avatarImg: { width: 80, height: 80, borderRadius: 40 },
  avatarBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  heroTitle: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 310,
  },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { height: 7, borderRadius: 3.5 },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 4 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 8 },
  segmentText: { fontSize: 13, fontWeight: '700' },
  field: { gap: 7 },
  label: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 13,
    fontSize: 15,
  },
  passwordWrap: { position: 'relative' },
  passwordInput: { paddingRight: 46 },
  eyeBtn: { position: 'absolute', right: 14, top: 14 },
  emailPill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { fontFamily: MONO_FONT, fontSize: 11.5, fontWeight: '600' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  toggleGroup: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  toggleTitle: { fontSize: 14.5, fontWeight: '700' },
  toggleSub: { fontSize: 12.5, marginTop: 2 },
  previewCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  featureIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryPhoto: { width: '100%', height: 170, borderRadius: 12 },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 15.5, fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ghostBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  secondaryBtnText: { fontSize: 15, fontWeight: '700' },
  textLinkBtn: { alignSelf: 'center', paddingVertical: 10 },
});
