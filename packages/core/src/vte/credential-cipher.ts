import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';
const KEY_SALT = 'victor-credential-cipher-v1';

function resolveMasterSecret(): string | null {
  if (typeof process === 'undefined' || !process.env) return null;
  return (
    process.env.VICTOR_CREDENTIAL_KEY?.trim() ||
    process.env.VICTOR_AUTH_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    null
  );
}

function deriveKey(secret: string): Buffer {
  return crypto.scryptSync(secret, KEY_SALT, 32);
}

/**
 * Encrypts a user-configured provider credential with AES-256-GCM before DB persistence.
 * Returns the original value if already encrypted or if no server-side cipher secret is available.
 */
export function encryptCredential(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith(PREFIX)) return trimmed;

  const secret = resolveMasterSecret();
  if (!secret) {
    throw new Error('Server credential encryption key is not configured.');
  }

  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a stored provider credential. Supports legacy plaintext rows transparently
 * when they do not carry the `enc:v1:` prefix.
 */
export function decryptCredential(stored: string): string {
  const trimmed = stored.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith(PREFIX)) return trimmed;

  const secret = resolveMasterSecret();
  if (!secret) {
    throw new Error('Server credential decryption key is not configured.');
  }

  const parts = trimmed.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted credential payload.');
  }

  const [ivHex, tagHex, dataHex] = parts;
  const key = deriveKey(secret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function isEncryptedCredential(value: string): boolean {
  return typeof value === 'string' && value.startsWith(PREFIX);
}
