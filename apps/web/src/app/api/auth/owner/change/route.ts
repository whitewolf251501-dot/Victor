import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  generateRecoveryKey,
  hashSecret,
  resolveExistingOwnerUser,
  saveOwnerAuthRecord,
  signTrustedDeviceToken,
  TRUSTED_DEVICE_COOKIE,
  TRUSTED_DEVICE_MAX_AGE_SEC,
  validateNewCredentials,
  verifySecret,
} from '@/lib/victor/owner-auth';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized: Active session required.' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      currentPassword?: string;
      newPassword?: string;
      newPin?: string;
    };

    const validationError = validateNewCredentials(body.newPassword ?? '', body.newPin ?? '');
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const { serviceClient, owner, authRecord } = await resolveExistingOwnerUser();
    if (user.id !== owner.id) {
      return NextResponse.json({ error: 'Forbidden: Owner mismatch.' }, { status: 403 });
    }
    if (!authRecord?.configured) {
      return NextResponse.json(
        { error: 'Owner authentication is not configured yet.' },
        { status: 400 }
      );
    }

    const currentPassword = body.currentPassword ?? '';
    const valid =
      currentPassword.length > 0 && (await verifySecret(currentPassword, authRecord.passwordHash));
    if (!valid) {
      return NextResponse.json({ error: 'Current Master Password is incorrect.' }, { status: 401 });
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

    const trustedToken = signTrustedDeviceToken(owner.id, nextVersion);
    const response = NextResponse.json({ ok: true, recoveryKey: nextRecoveryKey });
    response.cookies.set(TRUSTED_DEVICE_COOKIE, trustedToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: TRUSTED_DEVICE_MAX_AGE_SEC,
    });
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update credentials.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
