import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  checkAttemptLock,
  generateRecoveryKey,
  hashSecret,
  issueSupabaseSessionForOwner,
  nextFailureState,
  resolveExistingOwnerUser,
  saveOwnerAuthRecord,
  SCREEN_LOCK_COOKIE,
  signTrustedDeviceToken,
  TRUSTED_DEVICE_COOKIE,
  TRUSTED_DEVICE_MAX_AGE_SEC,
  validateNewCredentials,
  verifySecret,
} from '@/lib/victor/owner-auth';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      recoveryKey?: string;
      newPassword?: string;
      newPin?: string;
    };

    const validationError = validateNewCredentials(body.newPassword ?? '', body.newPin ?? '');
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const { serviceClient, owner, authRecord } = await resolveExistingOwnerUser();
    if (!authRecord?.configured) {
      return NextResponse.json(
        { error: 'Owner authentication is not configured yet.' },
        { status: 400 }
      );
    }

    const lock = checkAttemptLock(
      authRecord.recoveryLockedUntil,
      authRecord.failedRecoveryAttempts
    );
    if (lock.locked) {
      return NextResponse.json(
        {
          error: 'Too many recovery attempts.',
          reason: 'locked',
          lockedUntil: lock.lockedUntil,
        },
        { status: 429 }
      );
    }

    const normalizedKey = (body.recoveryKey ?? '').trim().toUpperCase();
    const valid =
      normalizedKey.length > 0 && (await verifySecret(normalizedKey, authRecord.recoveryHash));
    if (!valid) {
      const fail = nextFailureState(lock.failedAttempts);
      await saveOwnerAuthRecord(serviceClient, owner, {
        ...authRecord,
        failedRecoveryAttempts: fail.failedAttempts,
        recoveryLockedUntil: fail.lockedUntil,
        updatedAt: new Date().toISOString(),
      });
      if (fail.lockedUntil) {
        return NextResponse.json(
          {
            error: 'Too many recovery attempts.',
            reason: 'locked',
            lockedUntil: fail.lockedUntil,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error: 'Recovery key did not match.',
          reason: 'invalid',
          remainingAttempts: fail.remainingAttempts,
        },
        { status: 401 }
      );
    }

    const nextRecoveryKey = generateRecoveryKey();
    const [passwordHash, pinHash, recoveryHash] = await Promise.all([
      hashSecret(body.newPassword!),
      hashSecret(body.newPin!),
      hashSecret(nextRecoveryKey),
    ]);

    const nextVersion = authRecord.version + 1;
    await saveOwnerAuthRecord(serviceClient, owner, {
      ...authRecord,
      version: nextVersion,
      passwordHash,
      pinHash,
      recoveryHash,
      failedPasswordAttempts: 0,
      passwordLockedUntil: null,
      failedPinAttempts: 0,
      pinLockedUntil: null,
      failedRecoveryAttempts: 0,
      recoveryLockedUntil: null,
      updatedAt: new Date().toISOString(),
    });

    const supabase = await createClient();
    const sessionPayload = await issueSupabaseSessionForOwner(serviceClient, supabase, owner);
    const isAndroidClient = request.headers.get('x-victor-client') === 'android';

    const trustedToken = signTrustedDeviceToken(owner.id, nextVersion);
    const response = NextResponse.json(
      isAndroidClient
        ? {
            ok: true,
            recoveryKey: nextRecoveryKey,
            session: sessionPayload,
            trustedDeviceToken: trustedToken,
          }
        : { ok: true, recoveryKey: nextRecoveryKey }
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
    const message = err instanceof Error ? err.message : 'Recovery failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
