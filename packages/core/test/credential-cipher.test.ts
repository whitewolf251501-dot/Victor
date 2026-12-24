import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptCredential, decryptCredential, isEncryptedCredential } from '../src/vte/credential-cipher';

test('CredentialCipher encrypts and decrypts secrets with AES-256-GCM', () => {
  process.env.VICTOR_CREDENTIAL_KEY = 'test-master-secret-key-for-victor-2026';
  const raw = 'AIzaSyTestSecretKeyValue1234567890';
  const encrypted = encryptCredential(raw);

  assert.notEqual(encrypted, raw);
  assert.equal(isEncryptedCredential(encrypted), true);
  assert.equal(decryptCredential(encrypted), raw);
  // Idempotent on already encrypted values
  assert.equal(encryptCredential(encrypted), encrypted);
});

test('CredentialCipher transparently reads legacy plaintext credentials', () => {
  process.env.VICTOR_CREDENTIAL_KEY = 'test-master-secret-key-for-victor-2026';
  const legacy = 'sk-legacy-plaintext-key';
  assert.equal(isEncryptedCredential(legacy), false);
  assert.equal(decryptCredential(legacy), legacy);
});

test('CredentialCipher rejects tampered ciphertext', () => {
  process.env.VICTOR_CREDENTIAL_KEY = 'test-master-secret-key-for-victor-2026';
  const encrypted = encryptCredential('super-secret-value');
  const tampered = encrypted.slice(0, -2) + 'ff';
  assert.throws(() => decryptCredential(tampered));
});
