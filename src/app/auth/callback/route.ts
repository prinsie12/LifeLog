import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/env';
import { sanitizeNextPath } from '@/lib/security/routes';
import { createClient } from '@/lib/supabase/server';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'recovery',
  'invite',
  'magiclink',
  'email',
  'email_change',
]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const typeParam = searchParams.get('type');
  const requestedNext = sanitizeNextPath(searchParams.get('next'));

  if (!getSupabasePublicConfig()) {
    return NextResponse.redirect(new URL('/?setup=supabase', origin));
  }

  const supabase = await createClient();
  let authFailed = false;
  let crossDeviceConfirmed = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const msg = error.message.toLowerCase();
      // When a signup verification link is opened on a second device/browser (e.g. Gmail on phone),
      // Supabase already verified the email before redirecting, and only the local PKCE cookie is absent.
      if (msg.includes('code verifier') || msg.includes('pkce')) {
        crossDeviceConfirmed = true;
      } else {
        authFailed = true;
      }
    }
  } else if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam as EmailOtpType,
    });
    if (error) {
      authFailed = true;
    }
  } else {
    // Implicit mobile/email redirect lands with URL hash fragments (#access_token=...);
    // redirect cleanly to the client confirmation page instead of throwing an error.
    return NextResponse.redirect(new URL('/auth/confirmed', origin));
  }

  if (crossDeviceConfirmed) {
    return NextResponse.redirect(new URL('/login?verified=1', origin));
  }

  if (authFailed) {
    const errorUrl = new URL('/login', origin);
    errorUrl.searchParams.set('error', 'verification_failed');
    return NextResponse.redirect(errorUrl);
  }

  // Always preserve password-reset destination during recovery flow.
  if (requestedNext === '/reset-password' || typeParam === 'recovery') {
    return NextResponse.redirect(new URL('/reset-password', origin));
  }

  // Route newly verified users through onboarding if they have not completed profile setup.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('onboarding_completed_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!profile?.onboarding_completed_at) {
      const confirmedUrl = new URL('/auth/confirmed', origin);
      confirmedUrl.searchParams.set('verified', '1');
      confirmedUrl.searchParams.set('next', '/onboarding');
      return NextResponse.redirect(confirmedUrl);
    }
  }

  return NextResponse.redirect(new URL(requestedNext, origin));
}
