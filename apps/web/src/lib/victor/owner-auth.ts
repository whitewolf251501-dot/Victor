import crypto from 'node:crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/admin';

export const TRUSTED_DEVICE_COOKIE = 'victor_trusted_device';
export const SCREEN_LOCK_COOKIE = 'victor_screen_locked';
export const TRUSTED_DEVICE_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;
const PASSWORD_MIN_LENGTH = 10;
const PIN_PATTERN = /^\d{6}$/;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface StoredOwnerAuthRecord {
  configured: true;
  version: number;
  passwordHash: string;
  pinHash: string;
  recoveryHash: string;
  failedPasswordAttempts: number;
  passwordLockedUntil: number | null;
  failedPinAttempts: number;
  pinLockedUntil: number | null;
  failedRecoveryAttempts: number;
  recoveryLockedUntil: number | null;
  initializedAt: string;
  updatedAt: string;
}

export interface TrustedDevicePayload {
  ownerId: string;
  version: number;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
}

// Ephemeral one-time bootstrap code generated in memory if VICTOR_BOOTSTRAP_TOKEN is not set.
let ephemeralBootstrapCode: string | null = null;

function getEphemeralBootstrapCode(): string {
  if (!ephemeralBootstrapCode) {
    ephemeralBootstrapCode = crypto.randomBytes(12).toString('hex').toUpperCase();
    console.info(
      `[VICTOR BOOTSTRAP] Owner authentication is not initialized. One-time bootstrap code: ${ephemeralBootstrapCode}`
    );
  }
  return ephemeralBootstrapCode;
}

export function verifyBootstrapAuthorization(providedToken: string | undefined): boolean {
  const configuredToken = process.env.VICTOR_BOOTSTRAP_TOKEN?.trim();
  const expected = configuredToken || getEphemeralBootstrapCode();
  const candidate = (providedToken ?? '').trim();
  if (!candidate || candidate.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(candidate, 'utf8'), Buffer.from(expected, 'utf8'));
}

export function isBootstrapEnvConfigured(): boolean {
  return Boolean(process.env.VICTOR_BOOTSTRAP_TOKEN?.trim());
}

export async function hashSecret(secret: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      secret,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, key) => (err ? reject(err) : resolve(key))
    );
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived.toString('hex')}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!salt || !expectedHex || !Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(secret, salt, expectedBuf.length, { N: n, r, p }, (err, key) =>
      err ? reject(err) : resolve(key)
    );
  });
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function generateRecoveryKey(): string {
  const bytes = crypto.randomBytes(16);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += 4) {
    groups.push(chars.slice(i, i + 4).join(''));
  }
  return groups.join('-');
}

function getSigningKey(): Buffer {
  const base =
    process.env.VICTOR_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    '';
  if (!base) {
    throw new Error('Server signing secret is not configured.');
  }
  return crypto.createHash('sha256').update(`victor-trusted-device:${base}`).digest();
}

export function signTrustedDeviceToken(ownerId: string, version: number): string {
  const now = Date.now();
  const payload: TrustedDevicePayload = {
    ownerId,
    version,
    issuedAt: now,
    expiresAt: now + TRUSTED_DEVICE_MAX_AGE_SEC * 1000,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyTrustedDeviceToken(
  token: string | undefined,
  expectedOwnerId: string,
  expectedVersion: number
): boolean {
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TrustedDevicePayload;
    if (payload.ownerId !== expectedOwnerId) return false;
    if (payload.version !== expectedVersion) return false;
    if (typeof payload.expiresAt !== 'number' || payload.expiresAt <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export async function resolveExistingOwnerUser(): Promise<{
  serviceClient: SupabaseClient;
  owner: User;
  authRecord: StoredOwnerAuthRecord | null;
}> {
  const serviceClient = createServiceClient();
  if (!serviceClient) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for owner authentication.');
  }
  const { data, error } = await serviceClient.auth.admin.listUsers({ page: 1, perPage: 20 });
  if (error) {
    throw new Error(`Failed to query owner account: ${error.message}`);
  }
  const users = data?.users ?? [];
  if (users.length === 0) {
    throw new Error('No existing Victor owner account found in Supabase Auth.');
  }
  // Prefer the account that already has victor_owner_auth, or oldest primary user.
  const sorted = [...users].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  const owner =
    sorted.find((u) => Boolean((u.app_metadata as Record<string, unknown>)?.victor_owner_auth)) ??
    sorted[0];

  const rawRecord = (owner.app_metadata as Record<string, unknown> | undefined)
    ?.victor_owner_auth as StoredOwnerAuthRecord | undefined;

  return {
    serviceClient,
    owner,
    authRecord: rawRecord?.configured ? rawRecord : null,
  };
}

export async function saveOwnerAuthRecord(
  serviceClient: SupabaseClient,
  owner: User,
  record: StoredOwnerAuthRecord
): Promise<void> {
  const nextMeta = {
    ...(owner.app_metadata ?? {}),
    victor_owner_auth: record,
  };
  const { error } = await serviceClient.auth.admin.updateUserById(owner.id, {
    app_metadata: nextMeta,
  });
  if (error) {
    throw new Error(`Failed to persist owner credentials: ${error.message}`);
  }
}

export async function issueSupabaseSessionForOwner(
  serviceClient: SupabaseClient,
  supabase: SupabaseClient,
  owner: User
): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user_id: string;
} | null> {
  if (!owner.email) {
    throw new Error('Existing owner record lacks internal auth identifier.');
  }
  const { data: linkData, error: linkErr } = await serviceClient.auth.admin.generateLink({
    type: 'magiclink',
    email: owner.email,
  });
  const tokenHash = linkData?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    throw new Error(linkErr?.message || 'Failed to issue owner session.');
  }
  const { data: verifyData, error: verifyErr } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: 'magiclink',
  });
  if (verifyErr) {
    throw new Error(`Failed to establish session cookie: ${verifyErr.message}`);
  }
  const sess = verifyData?.session;
  if (!sess) return null;
  return {
    access_token: sess.access_token,
    refresh_token: sess.refresh_token,
    expires_in: sess.expires_in,
    user_id: owner.id,
  };
}

export function validateNewCredentials(password: string, pin: string): string | null {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return `Master password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (typeof pin !== 'string' || !PIN_PATTERN.test(pin)) {
    return 'PIN must be exactly 6 digits.';
  }
  return null;
}

export function checkAttemptLock(
  lockedUntil: number | null,
  failedAttempts: number
): { locked: boolean; lockedUntil: number | null; failedAttempts: number } {
  if (lockedUntil && lockedUntil > Date.now()) {
    return { locked: true, lockedUntil, failedAttempts };
  }
  if (lockedUntil) {
    return { locked: false, lockedUntil: null, failedAttempts: 0 };
  }
  return { locked: false, lockedUntil: null, failedAttempts };
}

export function nextFailureState(failedAttempts: number): {
  failedAttempts: number;
  lockedUntil: number | null;
  remainingAttempts: number;
} {
  const next = failedAttempts + 1;
  if (next >= MAX_FAILED_ATTEMPTS) {
    return {
      failedAttempts: next,
      lockedUntil: Date.now() + LOCKOUT_MS,
      remainingAttempts: 0,
    };
  }
  return {
    failedAttempts: next,
    lockedUntil: null,
    remainingAttempts: MAX_FAILED_ATTEMPTS - next,
  };
}
