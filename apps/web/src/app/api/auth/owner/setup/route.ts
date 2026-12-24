import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  generateRecoveryKey,
  hashSecret,
  issueSupabaseSessionForOwner,
  resolveExistingOwnerUser,
  saveOwnerAuthRecord,
  SCREEN_LOCK_COOKIE,
  signTrustedDeviceToken,
  TRUSTED_DEVICE_COOKIE,
  TRUSTED_DEVICE_MAX_AGE_SEC,
  validateNewCredentials,
  verifyBootstrapAuthorization,
  type StoredOwnerAuthRecord,
} from '@/lib/victor/owner-auth';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      password?: string;
      pin?: string;
      bootstrapToken?: string;
    };

    const validationError = validateNewCredentials(body.password ?? '', body.pin ?? '');
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const supabase = await createClient();
    const [{ data: userData }, { serviceClient, owner, authRecord }] = await Promise.all([
      supabase.auth.getUser(),
      resolveExistingOwnerUser(),
    ]);

    if (authRecord?.configured) {
      return NextResponse.json(
        { error: 'Owner authentication is already configured. Setup can only run once.' },
        { status: 409 }
      );
    }

    const hasExistingOwnerSession = Boolean(userData?.user && userData.user.id === owner.id);
    const hasBootstrapAuth = verifyBootstrapAuthorization(body.bootstrapToken);
    if (!hasExistingOwnerSession && !hasBootstrapAuth) {
      return NextResponse.json(
        { error: 'Valid owner bootstrap authorization code is required.' },
        { status: 403 }
      );
    }

    const recoveryKey = generateRecoveryKey();
    const [passwordHash, pinHash, recoveryHash] = await Promise.all([
      hashSecret(body.password!),
      hashSecret(body.pin!),
      hashSecret(recoveryKey),
    ]);

    const nowIso = new Date().toISOString();
    const record: StoredOwnerAuthRecord = {
      configured: true,
      version: 1,
      passwordHash,
      pinHash,
      recoveryHash,
      failedPasswordAttempts: 0,
      passwordLockedUntil: null,
      failedPinAttempts: 0,
      pinLockedUntil: null,
      failedRecoveryAttempts: 0,
      recoveryLockedUntil: null,
      initializedAt: nowIso,
      updatedAt: nowIso,
    };

    await saveOwnerAuthRecord(serviceClient, owner, record);
    const sessionPayload = await issueSupabaseSessionForOwner(serviceClient, supabase, owner);
    const isAndroidClient = request.headers.get('x-victor-client') === 'android';

    const trustedToken = signTrustedDeviceToken(owner.id, record.version);
    const response = NextResponse.json(
      isAndroidClient
        ? {
            ok: true,
            recoveryKey,
            session: sessionPayload,
            trustedDeviceToken: trustedToken,
          }
        : { ok: true, recoveryKey },
      { status: 201 }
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
    const message = err instanceof Error ? err.message : 'Owner setup failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
