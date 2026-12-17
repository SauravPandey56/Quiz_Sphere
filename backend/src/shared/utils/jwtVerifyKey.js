import { createSecretKey, KeyObject } from 'node:crypto';

// jsonwebtoken 9 turns a string secret into a crypto KeyObject on every
// jwt.verify call (it first tries createPublicKey, which throws for an HMAC
// secret, then falls back to createSecretKey). Under load that was about 5 %
// of the API's main-thread CPU (Phase F §19). Building the KeyObject once per
// secret value gives jwt.verify exactly the same key without the per-request
// work. Tokens, algorithms and error behaviour are unchanged.
//
// Keyed by the secret's value, so a changed JWT_SECRET (tests, rotation)
// gets a new key. Missing/empty secrets are passed through untouched so
// jsonwebtoken reports them exactly as before.
const MAX_KEYS = 8;
const keys = new Map();

export const getHmacVerifyKey = (secret) => {
  if (secret instanceof KeyObject) return secret;
  if (typeof secret !== 'string' || secret.length === 0) return secret;

  let key = keys.get(secret);
  if (!key) {
    if (keys.size >= MAX_KEYS) keys.clear();
    key = createSecretKey(Buffer.from(secret, 'utf8'));
    keys.set(secret, key);
  }
  return key;
};
