import React from 'react';
import {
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
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { GlassSurface } from '../components/GlassSurface';
import { useWorkspace } from '../context/WorkspaceContext';
import { MONO_FONT } from '../theme/tokens';
import type { ThemePreference } from '../types/domain';

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Asia/Tokyo',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Australia/Sydney',
];

export function AuthOnboardingScreen() {
  const {
    cloudEnabled,
    state,
    palette,
    authSignIn,
    authSignUp,
    authVerifyEmailOtp,
    authResendVerification,
    authRequestPasswordReset,
    signInLocal,
    completeOnboarding,
    updateSettings,
  } = useWorkspace();
  const [authTab, setAuthTab] = React.useState<'login' | 'signup'>('login');
  const [email, setEmail] = React.useState(state.profile.email || '');
  const [password, setPassword] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = React.useState<string | null>(null);
  const [displayName, setDisplayName] = React.useState(
    state.profile.displayName === 'Personal Workspace' ? '' : state.profile.displayName
  );
  const [timezone, setTimezone] = React.useState(state.profile.timezone || 'UTC');
  const [inAppEnabled, setInAppEnabled] = React.useState(state.settings.inAppNotificationsEnabled);
  const [quietHours, setQuietHours] = React.useState(state.settings.quietHoursEnabled);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const showOnboarding = state.signedIn && !state.onboardingCompleted;

  const handleAuthSubmit = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (authTab === 'signup' && password.length < 10) {
      setError('Password must be at least 10 characters.');
      return;
    }
    if (authTab === 'login' && !password) {
      setError('Enter your password to sign in.');
      return;
    }

    if (!cloudEnabled) {
      signInLocal(email, displayName, authTab === 'login');
      return;
    }

    setSubmitting(true);
    try {
      if (authTab === 'login') {
        const res = await authSignIn(email, password);
        if (!res.ok) setError(res.error ?? 'Sign-in failed.');
      } else {
        const res = await authSignUp(email, password, displayName);
        if (!res.ok) {
          setError(res.error ?? 'Could not create account.');
        } else if (res.needsVerification) {
          setPendingVerifyEmail(email.trim().toLowerCase());
          setNotice(
            'Account created. Tap the verification link in your inbox (or enter your 6-digit code below), then sign in.'
          );
          setAuthTab('login');
          setPassword('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!pendingVerifyEmail || otpCode.trim().length < 6) {
      setError('Enter the 6-digit code from your confirmation email.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await authVerifyEmailOtp(pendingVerifyEmail, otpCode);
      if (!res.ok) {
        setError(res.error ?? 'Verification code invalid or expired.');
      } else {
        setPendingVerifyEmail(null);
        setOtpCode('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    const targetEmail = (pendingVerifyEmail || email).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Enter your email address first.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await authResendVerification(targetEmail);
      if (!res.ok) {
        setError(res.error ?? 'Could not resend verification email.');
      } else {
        setNotice(`Sent a fresh verification email to ${targetEmail}.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <GlassBackdrop palette={palette} />
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {/* Brand Header */}
            <View style={styles.brandRow}>
              <View style={[styles.brandMark, { backgroundColor: palette.accent }]}>
                <View style={[styles.brandDot, { backgroundColor: palette.accentForeground }]} />
                <View style={[styles.brandRail, { backgroundColor: palette.accentForeground }]} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.brandTitle, { color: palette.ink }]}>LIFELOG</Text>
                <Text style={[styles.brandSub, { color: palette.inkMuted }]}>
                  YOUR LIFE, REMEMBERED.
                </Text>
              </View>
              <GlassSurface palette={palette} radius={10} contentStyle={styles.themePill}>
                {(['light', 'dark', 'system'] as ThemePreference[]).map((mode) => {
                  const active = state.settings.theme === mode;
                  return (
                    <Pressable
                      key={mode}
                      onPress={() => updateSettings({ theme: mode })}
                      style={[
                        styles.themeBtn,
                        active && { backgroundColor: palette.accent },
                      ]}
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
              </GlassSurface>
            </View>

            {/* Monochrome Form Container */}
            <GlassSurface palette={palette} radius={14} strong contentStyle={styles.cardBody}>
              {showOnboarding ? (
                <View style={styles.formBlock}>
                  <Text style={[styles.badgeText, { color: palette.inkMuted }]}>
                    01 — PROFILE SETUP
                  </Text>
                  <Text style={[styles.heading, { color: palette.ink }]}>
                    Personalize your daily rhythm
                  </Text>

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

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.ink }]}>Timezone</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipRow}
                    >
                      {Array.from(new Set([state.profile.timezone, ...COMMON_TIMEZONES])).map(
                        (tz) => {
                          const active = timezone === tz;
                          return (
                            <Pressable
                              key={tz}
                              onPress={() => setTimezone(tz)}
                              style={[
                                styles.chip,
                                {
                                  borderColor: active ? palette.accent : palette.line,
                                  backgroundColor: active
                                    ? palette.accent
                                    : palette.surfaceElevated,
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
                        }
                      )}
                    </ScrollView>
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.toggleTitle, { color: palette.ink }]}>
                        Daily reminder notifications
                      </Text>
                      <Text style={[styles.toggleSub, { color: palette.inkMuted }]}>
                        Surface upcoming tasks & pulse alerts
                      </Text>
                    </View>
                    <Switch value={inAppEnabled} onValueChange={setInAppEnabled} />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.toggleTitle, { color: palette.ink }]}>
                        Quiet hours (22:00 – 07:00)
                      </Text>
                      <Text style={[styles.toggleSub, { color: palette.inkMuted }]}>
                        Protect rest hours overnight
                      </Text>
                    </View>
                    <Switch value={quietHours} onValueChange={setQuietHours} />
                  </View>

                  <Pressable
                    onPress={() =>
                      completeOnboarding({
                        displayName: displayName || state.profile.displayName,
                        timezone,
                        theme: state.settings.theme,
                        inAppNotificationsEnabled: inAppEnabled,
                        quietHoursEnabled: quietHours,
                      })
                    }
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      Enter LIFELOG →
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.formBlock}>
                  <View style={styles.heroHeader}>
                    <Text style={[styles.badgeText, { color: palette.inkMuted }]}>
                      01 — ACCESS
                    </Text>
                    <Text style={[styles.heading, { color: palette.ink }]}>
                      Own your day, remember your life.
                    </Text>
                    <Text style={[styles.subtext, { color: palette.inkSecondary }]}>
                      Your living timeline, daily reminders, and private memories in one quiet
                      monochrome workspace.
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.segment,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        setAuthTab('login');
                        setError(null);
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
                        Sign in
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setAuthTab('signup');
                        setError(null);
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
                        Create account
                      </Text>
                    </Pressable>
                  </View>

                  {error && (
                    <View
                      style={[
                        styles.errorBox,
                        { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
                      ]}
                    >
                      <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                    </View>
                  )}

                  {notice && (
                    <View
                      style={[
                        styles.errorBox,
                        { backgroundColor: palette.surfaceMuted, borderColor: palette.lineStrong, gap: 10 },
                      ]}
                    >
                      <Text style={[styles.errorText, { color: palette.ink }]}>{notice}</Text>
                      {pendingVerifyEmail && (
                        <View style={{ gap: 8 }}>
                          <TextInput
                            value={otpCode}
                            onChangeText={setOtpCode}
                            keyboardType="number-pad"
                            maxLength={8}
                            placeholder="Optional 6-digit email code"
                            placeholderTextColor={palette.inkMuted}
                            style={[
                              styles.input,
                              {
                                backgroundColor: palette.surfaceElevated,
                                borderColor: palette.line,
                                color: palette.ink,
                                fontFamily: MONO_FONT,
                              },
                            ]}
                          />
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable
                              onPress={() => void handleVerifyOtp()}
                              disabled={submitting || otpCode.trim().length < 6}
                              style={[
                                styles.secondaryBtn,
                                {
                                  flex: 1,
                                  borderColor: palette.accent,
                                  backgroundColor:
                                    otpCode.trim().length >= 6
                                      ? palette.accent
                                      : palette.surfaceElevated,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.secondaryBtnText,
                                  {
                                    color:
                                      otpCode.trim().length >= 6
                                        ? palette.accentForeground
                                        : palette.inkMuted,
                                  },
                                ]}
                              >
                                Verify code
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void handleResend()}
                              disabled={submitting}
                              style={[
                                styles.secondaryBtn,
                                {
                                  flex: 1,
                                  borderColor: palette.line,
                                  backgroundColor: palette.surfaceElevated,
                                },
                              ]}
                            >
                              <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                                Resend email
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  )}

                  {authTab === 'signup' && (
                    <View style={styles.field}>
                      <Text style={[styles.label, { color: palette.ink }]}>Display Name</Text>
                      <TextInput
                        value={displayName}
                        onChangeText={setDisplayName}
                        placeholder="Alex Rivera"
                        placeholderTextColor={palette.inkMuted}
                        style={[
                          styles.input,
                          {
                            backgroundColor: palette.glassStrongFill,
                            borderColor: palette.line,
                            color: palette.ink,
                          },
                        ]}
                      />
                    </View>
                  )}

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.ink }]}>Email</Text>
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
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      placeholder={
                        authTab === 'signup' ? 'At least 10 characters' : 'Enter password'
                      }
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

                  <Pressable
                    onPress={() => void handleAuthSubmit()}
                    disabled={submitting}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: palette.accent, opacity: submitting ? 0.65 : 1 },
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentForeground }]}>
                      {submitting
                        ? 'Connecting...'
                        : authTab === 'login'
                          ? 'Sign in to LIFELOG'
                          : 'Create private account'}
                    </Text>
                  </Pressable>

                  {cloudEnabled && authTab === 'login' && (
                    <Pressable
                      disabled={submitting}
                      onPress={async () => {
                        setError(null);
                        setNotice(null);
                        setSubmitting(true);
                        const res = await authRequestPasswordReset(email);
                        setSubmitting(false);
                        if (!res.ok) {
                          setError(res.error ?? 'Could not send password recovery email.');
                        } else {
                          setNotice(
                            `Password recovery link sent to ${email.trim().toLowerCase()}. Open the link to set a new password.`
                          );
                        }
                      }}
                      style={{ alignSelf: 'center', paddingVertical: 6 }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '600', color: palette.inkSecondary }}>
                        Forgot password? Send recovery email
                      </Text>
                    </Pressable>
                  )}

                  {!cloudEnabled && (
                    <Pressable
                      onPress={() => signInLocal('preview@lifelog.app', 'Alex', true)}
                      style={[
                        styles.secondaryBtn,
                        { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: palette.accent }]}>
                        Skip straight into UI Preview →
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}
            </GlassSurface>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 48, gap: 22 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.5,
  },
  brandDot: { width: 5, height: 5, borderRadius: 2.5 },
  brandRail: { width: 2.5, height: 12, borderRadius: 1.5 },
  brandTitle: { fontSize: 16, fontWeight: '800', letterSpacing: 1.2 },
  brandSub: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '600', letterSpacing: 0.9 },
  themePill: { flexDirection: 'row', padding: 3, gap: 2 },
  themeBtn: { padding: 7, borderRadius: 7 },
  cardBody: { padding: 20 },
  formBlock: { gap: 15 },
  heroHeader: { gap: 6 },
  badgeText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  subtext: { fontSize: 13.5, lineHeight: 20 },
  segment: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 7 },
  segmentText: { fontSize: 13, fontWeight: '700' },
  errorBox: { borderWidth: 1, borderRadius: 8, padding: 11 },
  errorText: { fontSize: 13, fontWeight: '600' },
  field: { gap: 6 },
  label: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
  },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 11, paddingVertical: 7 },
  chipText: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '600' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  toggleTitle: { fontSize: 14, fontWeight: '700' },
  toggleSub: { fontSize: 12, marginTop: 1 },
  primaryBtn: {
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 14.5, fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { fontSize: 13.5, fontWeight: '700' },
});
