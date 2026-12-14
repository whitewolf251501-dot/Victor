import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAttemptLock,
  generateRecoveryKey,
  hashSecret,
  nextFailureState,
  signTrustedDeviceToken,
  validateNewCredentials,
  verifyBootstrapAuthorization,
  verifySecret,
  verifyTrustedDeviceToken,
} from '../../src/lib/victor/owner-auth';

test('scrypt hashSecret and verifySecret validate matching secrets and reject wrong ones', async () => {
  const hash = await hashSecret('VictorMasterPass#2026');
  assert.ok(hash.startsWith('scrypt$16384$8$1$'));
  assert.equal(await verifySecret('VictorMasterPass#2026', hash), true);
  assert.equal(await verifySecret('WrongPassword!123', hash), false);

  const pinHash = await hashSecret('246810');
  assert.equal(await verifySecret('246810', pinHash), true);
  assert.equal(await verifySecret('000000', pinHash), false);
});

test('validateNewCredentials enforces password length and 6-digit PIN format', () => {
  assert.ok(validateNewCredentials('short', '123456') !== null);
  assert.ok(validateNewCredentials('ValidMasterPass123', '12345') !== null);
  assert.ok(validateNewCredentials('ValidMasterPass123', '12ab56') !== null);
  assert.equal(validateNewCredentials('ValidMasterPass123', '123456'), null);
});

test('generateRecoveryKey produces formatted 128-bit recovery keys', () => {
  const k1 = generateRecoveryKey();
  const k2 = generateRecoveryKey();
  assert.match(k1, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);
  assert.notEqual(k1, k2);
});

test('trusted device HMAC token validates ownerId, version, and rejects tampered/rotated tokens', () => {
  const prevSecret = process.env.VICTOR_SESSION_SECRET;
  process.env.VICTOR_SESSION_SECRET = 'unit-test-signing-secret-key-32bytes';
  try {
    const token = signTrustedDeviceToken('owner-uuid-1', 1);
    assert.equal(verifyTrustedDeviceToken(token, 'owner-uuid-1', 1), true);
    assert.equal(verifyTrustedDeviceToken(token, 'owner-uuid-2', 1), false);
    assert.equal(verifyTrustedDeviceToken(token, 'owner-uuid-1', 2), false);
    assert.equal(verifyTrustedDeviceToken(`${token}tamper`, 'owner-uuid-1', 1), false);
  } finally {
    if (prevSecret === undefined) delete process.env.VICTOR_SESSION_SECRET;
    else process.env.VICTOR_SESSION_SECRET = prevSecret;
  }
});

test('bootstrap authorization rejects missing/invalid tokens and accepts exact VICTOR_BOOTSTRAP_TOKEN', () => {
  const prev = process.env.VICTOR_BOOTSTRAP_TOKEN;
  process.env.VICTOR_BOOTSTRAP_TOKEN = 'VICTOR-OWNER-INIT-9999';
  try {
    assert.equal(verifyBootstrapAuthorization(''), false);
    assert.equal(verifyBootstrapAuthorization('WRONG-TOKEN'), false);
    assert.equal(verifyBootstrapAuthorization('VICTOR-OWNER-INIT-9999'), true);
  } finally {
    if (prev === undefined) delete process.env.VICTOR_BOOTSTRAP_TOKEN;
    else process.env.VICTOR_BOOTSTRAP_TOKEN = prev;
  }
});

test('rate-limit failure counter locks after 5 attempts and clears after expiry', () => {
  let attempts = 0;
  let lockedUntil: number | null = null;
  for (let i = 0; i < 4; i++) {
    const fail = nextFailureState(attempts);
    attempts = fail.failedAttempts;
    lockedUntil = fail.lockedUntil;
    assert.equal(lockedUntil, null);
  }
  const fifth = nextFailureState(attempts);
  assert.equal(fifth.remainingAttempts, 0);
  assert.ok(typeof fifth.lockedUntil === 'number' && fifth.lockedUntil > Date.now());

  const activeLock = checkAttemptLock(fifth.lockedUntil, fifth.failedAttempts);
  assert.equal(activeLock.locked, true);

  const expiredLock = checkAttemptLock(Date.now() - 1000, fifth.failedAttempts);
  assert.equal(expiredLock.locked, false);
  assert.equal(expiredLock.failedAttempts, 0);
});
