import crypto from 'crypto';
import fernet from 'fernet';

function deriveDevKey() {
  const seed =
    process.env.SETTINGS_ENCRYPTION_KEY ||
    process.env.DATABASE_URL ||
    'growth-os-dev-key';
  const digest = crypto.createHash('sha256').update(seed, 'utf8').digest();
  return digest.toString('base64url');
}

function getSecret() {
  const raw = (process.env.SETTINGS_ENCRYPTION_KEY || '').trim();
  return raw || deriveDevKey();
}

export function encryptValue(plain) {
  if (!plain) return '';
  const secret = new fernet.Secret(getSecret());
  const token = new fernet.Token({ secret });
  return token.encode(plain);
}

export function decryptValue(cipher) {
  if (!cipher) return '';
  try {
    const secret = new fernet.Secret(getSecret());
    const token = new fernet.Token({ secret, token: cipher, ttl: 0 });
    return token.decode();
  } catch {
    throw new Error(
      'Could not decrypt stored settings. Check SETTINGS_ENCRYPTION_KEY matches the key used when secrets were saved.'
    );
  }
}

export function maskSecret(value) {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `••••••${value.slice(-4)}`;
}
