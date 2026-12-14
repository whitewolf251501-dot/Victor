import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  checkAttemptLock,
  issueSupabaseSessionForOwner,
  nextFailureState,
  resolveExistingOwnerUser,
  saveOwnerAuthRecord,
  SCREEN_LOCK_COOKIE,
  signTrustedDeviceToken,
  TRUSTED_DEVICE_COOKIE,
  TRUSTED_DEVICE_MAX_AGE_SEC,
  verifySecret,
  verifyTrustedDeviceToken,
} from '@/lib/victor/owner-auth';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      method?: 'password' | 'pin';
      password?: string;
      pin?: string;
    };

    const { serviceClient, owner, authRecord } = await resolveExistingOwnerUser();
    if (!authRecord?.configured) {
      return NextResponse.json(
        { error: 'Owner authentication is not configured yet.', reason: 'not_configured' },
        { status: 400 }
      );
    }

    const isAndroidClient = request.headers.get('x-victor-client') === 'android';

    if (body.method === 'pin') {
      const trustedCookie =
        request.cookies.get(TRUSTED_DEVICE_COOKIE)?.value ||
        request.headers.get('x-victor-trusted-device') ||
        undefined;
      const isTrusted = verifyTrustedDeviceToken(trustedCookie, owner.id, authRecord.version);
      if (!isTrusted) {
        return NextResponse.json(
          {
            error:
              'This device is not trusted for PIN quick unlock. Sign in with your Master Password first.',
            reason: 'untrusted_device',
          },
          { status: 403 }
        );
      }

      const lock = checkAttemptLock(authRecord.pinLockedUntil, authRecord.failedPinAttempts);
      if (lock.locked) {
        return NextResponse.json(
          { error: 'Too many PIN attempts.', reason: 'locked', lockedUntil: lock.lockedUntil },
          { status: 429 }
        );
      }

      const pin = body.pin ?? '';
      const valid = /^\d{6}$/.test(pin) && (await verifySecret(pin, authRecord.pinHash));
      if (!valid) {
        const fail = nextFailureState(lock.failedAttempts);
        await saveOwnerAuthRecord(serviceClient, owner, {
          ...authRecord,
          failedPinAttempts: fail.failedAttempts,
          pinLockedUntil: fail.lockedUntil,
          updatedAt: new Date().toISOString(),
        });
        if (fail.lockedUntil) {
          return NextResponse.json(
            { error: 'Too many PIN attempts.', reason: 'locked', lockedUntil: fail.lockedUntil },
            { status: 429 }
          );
        }
        return NextResponse.json(
          {
            error: 'Invalid PIN.',
            reason: 'invalid',
            remainingAttempts: fail.remainingAttempts,
          },
          { status: 401 }
        );
      }

      const supabase = await createClient();
      const { data: userData } = await supabase.auth.getUser();
      let sessionPayload = null;
      if (!userData?.user || userData.user.id !== owner.id || isAndroidClient) {
        sessionPayload = await issueSupabaseSessionForOwner(serviceClient, supabase, owner);
      }

      if (authRecord.failedPinAttempts > 0 || authRecord.pinLockedUntil) {
        await saveOwnerAuthRecord(serviceClient, owner, {
          ...authRecord,
          failedPinAttempts: 0,
          pinLockedUntil: null,
          updatedAt: new Date().toISOString(),
        });
      }

      const response = NextResponse.json(
        isAndroidClient ? { ok: true, session: sessionPayload } : { ok: true }
      );
      response.cookies.delete(SCREEN_LOCK_COOKIE);
      return response;
    }

    // Master password authentication
    const lock = checkAttemptLock(
      authRecord.passwordLockedUntil,
      authRecord.failedPasswordAttempts
    );
    if (lock.locked) {
      return NextResponse.json(
        {
          error: 'Too many password attempts.',
          reason: 'locked',
          lockedUntil: lock.lockedUntil,
        },
        { status: 429 }
      );
    }

    const password = body.password ?? '';
    const valid = password.length > 0 && (await verifySecret(password, authRecord.passwordHash));
    if (!valid) {
      const fail = nextFailureState(lock.failedAttempts);
      await saveOwnerAuthRecord(serviceClient, owner, {
        ...authRecord,
        failedPasswordAttempts: fail.failedAttempts,
        passwordLockedUntil: fail.lockedUntil,
        updatedAt: new Date().toISOString(),
      });
      if (fail.lockedUntil) {
        return NextResponse.json(
          {
            error: 'Too many password attempts.',
            reason: 'locked',
            lockedUntil: fail.lockedUntil,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error: 'Invalid Master Password.',
          reason: 'invalid',
          remainingAttempts: fail.remainingAttempts,
        },
        { status: 401 }
      );
    }

    const supabase = await createClient();
    const sessionPayload = await issueSupabaseSessionForOwner(serviceClient, supabase, owner);

    if (authRecord.failedPasswordAttempts > 0 || authRecord.passwordLockedUntil) {
      await saveOwnerAuthRecord(serviceClient, owner, {
        ...authRecord,
        failedPasswordAttempts: 0,
        passwordLockedUntil: null,
        updatedAt: new Date().toISOString(),
      });
    }

    const trustedToken = signTrustedDeviceToken(owner.id, authRecord.version);
    const response = NextResponse.json(
      isAndroidClient
        ? { ok: true, session: sessionPayload, trustedDeviceToken: trustedToken }
        : { ok: true }
    );
    response.cookies.set(TRUSTED_DEVICE_COOKIE, trustedToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: TRUSTED_DEVICE_MAX_AGE_SEC,
    });
    response.cookies.delete(SCREEN_LOCK_COOKIE);
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Authentication failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
