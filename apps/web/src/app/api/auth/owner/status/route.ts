import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  checkAttemptLock,
  isBootstrapEnvConfigured,
  resolveExistingOwnerUser,
  SCREEN_LOCK_COOKIE,
  TRUSTED_DEVICE_COOKIE,
  verifyBootstrapAuthorization,
  verifyTrustedDeviceToken,
} from '@/lib/victor/owner-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const [{ user: authUser }, { owner, authRecord }] = await Promise.all([
      authenticateRequest(request, supabase),
      resolveExistingOwnerUser(),
    ]);

    const configured = Boolean(authRecord?.configured);
    const authenticated = Boolean(authUser && authUser.id === owner.id);
    const trustedCookie =
      request.cookies.get(TRUSTED_DEVICE_COOKIE)?.value ||
      request.headers.get('x-victor-trusted-device') ||
      undefined;
    const trustedDevice =
      configured && authRecord
        ? verifyTrustedDeviceToken(trustedCookie, owner.id, authRecord.version)
        : false;
    const screenLocked = request.cookies.get(SCREEN_LOCK_COOKIE)?.value === '1';

    if (!configured) {
      // Ensure ephemeral bootstrap code is logged to server console if env token is unset.
      if (!isBootstrapEnvConfigured()) {
        verifyBootstrapAuthorization('');
      }
    }

    const passwordLock = authRecord
      ? checkAttemptLock(authRecord.passwordLockedUntil, authRecord.failedPasswordAttempts)
      : { lockedUntil: null };
    const pinLock = authRecord
      ? checkAttemptLock(authRecord.pinLockedUntil, authRecord.failedPinAttempts)
      : { lockedUntil: null };

    return NextResponse.json({
      configured,
      authenticated,
      trustedDevice,
      screenLocked,
      bootstrapEnvConfigured: isBootstrapEnvConfigured(),
      passwordLockedUntil: passwordLock.lockedUntil,
      pinLockedUntil: pinLock.lockedUntil,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to determine owner auth status.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
