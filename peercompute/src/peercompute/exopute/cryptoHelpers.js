/**
 * @fileoverview Shared cryptographic primitives for eXoPute:
 *   - 256-word unambiguous English mnemonic with SHA-256 checksum + PBKDF2-HMAC-SHA512 seed stretching
 *   - Ed25519 signing/verify & X25519 ECDH (@noble/curves)
 *   - Argon2id KEK derivation (@noble/hashes/argon2.js)
 *   - HKDF-SHA256, HMAC-SHA256, SHA-256 (@noble/hashes)
 *   - WebCrypto AES-256-GCM authenticated encryption
 */

import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8', { fatal: true });

// 256 distinct, easy-to-spell, prefix-clear English words (8 bits per word).
// 16 data words (128 bits) + 1 SHA-256 checksum word = 17-word phrase (or 33 words for 256-bit).
// Recovery also accepts any standard external 12/24-word BIP-39 phrase via PBKDF2-HMAC-SHA512.
export const SEED_WORDLIST = Object.freeze([
  'acorn', 'actor', 'adapt', 'adobe', 'agent', 'agile', 'alder', 'algae',
  'amber', 'ample', 'angel', 'ankle', 'anvil', 'apple', 'apron', 'arbor',
  'arena', 'argon', 'arrow', 'aspen', 'atlas', 'attic', 'audio', 'auger',
  'avert', 'awake', 'axiom', 'azure', 'badge', 'baker', 'banjo', 'barge',
  'basil', 'basin', 'bison', 'blade', 'blaze', 'bloom', 'board', 'bonus',
  'boxer', 'braid', 'brave', 'briar', 'brick', 'brine', 'brook', 'brush',
  'bugle', 'cabin', 'cable', 'cacti', 'cadet', 'camel', 'canal', 'candy',
  'canoe', 'caper', 'cargo', 'carol', 'cedar', 'cello', 'chalk', 'charm',
  'chase', 'chess', 'chime', 'chirp', 'cider', 'cigar', 'citrus', 'civic',
  'clamp', 'clasp', 'cliff', 'cloak', 'clock', 'cloud', 'clove', 'coach',
  'coast', 'cobra', 'cocoa', 'comet', 'coral', 'craft', 'crane', 'crate',
  'creek', 'crest', 'crisp', 'crown', 'crumb', 'crust', 'cubic', 'curry',
  'curve', 'cycle', 'daisy', 'dance', 'datum', 'delta', 'depot', 'derby',
  'digit', 'diner', 'dingo', 'disco', 'diver', 'dodge', 'donor', 'donut',
  'drape', 'drift', 'drill', 'droid', 'drone', 'druid', 'dunes', 'eagle',
  'earth', 'ebony', 'echo', 'edger', 'egret', 'elbow', 'elder', 'elfin',
  'ember', 'entry', 'epoch', 'equal', 'equip', 'ergo', 'ethos', 'evoke',
  'fable', 'facet', 'falcon', 'fancy', 'ferry', 'fetch', 'fiber', 'field',
  'fiery', 'finch', 'fjord', 'flame', 'flask', 'flint', 'flora', 'flute',
  'focus', 'forge', 'forum', 'foxes', 'frame', 'frank', 'fresh', 'frost',
  'fruit', 'fudge', 'gamma', 'gauge', 'gecko', 'genre', 'ghost', 'giant',
  'gizmo', 'glade', 'glare', 'gleam', 'glide', 'glint', 'globe', 'gloom',
  'glory', 'gloss', 'glove', 'glyph', 'gnome', 'goose', 'grace', 'grade',
  'grain', 'grand', 'grape', 'graph', 'grasp', 'gravel', 'green', 'grove',
  'guard', 'guest', 'guide', 'guild', 'habit', 'harbor', 'haste', 'haven',
  'hazel', 'hearth', 'hedge', 'helix', 'heron', 'hinge', 'hippo', 'hobby',
  'honey', 'horse', 'hound', 'hover', 'human', 'humid', 'humor', 'husky',
  'hydra', 'icicle', 'ideal', 'igloo', 'image', 'index', 'indigo', 'ingot',
  'inlet', 'inner', 'input', 'ionic', 'irony', 'ivory', 'jacks', 'jargon',
  'jazzy', 'jelly', 'jetty', 'jewel', 'jigsaw', 'joker', 'jolly', 'joust',
  'judge', 'juice', 'jumbo', 'junco', 'karma', 'kayak', 'kebab', 'keel',
  'kelp', 'kestrel', 'khaki', 'kiln', 'kiosk', 'knack', 'knoll', 'koala'
]);

const WORD_TO_INDEX = new Map(SEED_WORDLIST.map((word, idx) => [word, idx]));

export function randomBytes(length) {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

export function utf8ToBytes(str) {
  return ENCODER.encode(String(str));
}

export function bytesToUtf8(bytes) {
  return DECODER.decode(bytes);
}

export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex) {
  const clean = String(hex || '').trim().toLowerCase();
  if (!/^(?:[0-9a-f]{2})*$/u.test(clean)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(String(b64 || '').trim());
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(str) {
  let s = String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4 !== 0) s += '=';
  return base64ToBytes(s);
}

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return '{' + keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',') + '}';
}

export function zeroBytes(buf) {
  if (buf && typeof buf.fill === 'function') buf.fill(0);
}

export function generateSeedPhrase(entropyBits = 128) {
  if (entropyBits !== 128 && entropyBits !== 256) {
    throw new RangeError('entropyBits must be 128 or 256');
  }
  const entropy = randomBytes(entropyBits / 8);
  const checksum = sha256(entropy)[0];
  const words = [];
  for (let i = 0; i < entropy.length; i += 1) {
    words.push(SEED_WORDLIST[entropy[i]]);
  }
  words.push(SEED_WORDLIST[checksum]);
  zeroBytes(entropy);
  return words.join(' ');
}

export function validateSeedPhrase(phrase) {
  const words = String(phrase || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 17 || words.length === 33) {
    const indices = words.map((w) => WORD_TO_INDEX.get(w));
    if (indices.some((idx) => idx === undefined)) {
      return { valid: false, format: 'exopute-checksum', reason: 'Unknown word in seed phrase' };
    }
    const entropy = Uint8Array.from(indices.slice(0, -1));
    const expectedCheck = sha256(entropy)[0];
    if (indices[indices.length - 1] !== expectedCheck) {
      return { valid: false, format: 'exopute-checksum', reason: 'Seed phrase checksum mismatch (check for typos)' };
    }
    return { valid: true, format: 'exopute-checksum', wordCount: words.length };
  }
  if (words.length === 12 || words.length === 24) {
    return { valid: true, format: 'external-bip39', wordCount: words.length };
  }
  return { valid: false, format: 'unknown', reason: 'Expected 17/33-word eXoPute phrase or 12/24-word BIP-39 phrase' };
}

export async function seedPhraseToMasterSeed(phrase, passphrase = '') {
  const normalized = String(phrase || '').trim().toLowerCase().split(/\s+/).filter(Boolean).join(' ');
  const check = validateSeedPhrase(normalized);
  if (!check.valid) {
    throw new Error(check.reason || 'Invalid seed phrase');
  }
  const salt = utf8ToBytes(`mnemonic${passphrase || ''}`);
  return pbkdf2Async(sha512, utf8ToBytes(normalized), salt, { c: 2048, dkLen: 64 });
}

export function hkdfSha256(ikm, info, length = 32, salt = new Uint8Array(0)) {
  return hkdf(sha256, ikm, salt, typeof info === 'string' ? utf8ToBytes(info) : info, length);
}

export function hmacSha256(key, data) {
  return hmac(sha256, key, typeof data === 'string' ? utf8ToBytes(data) : data);
}

export function sha256Bytes(data) {
  return sha256(typeof data === 'string' ? utf8ToBytes(data) : data);
}

export function sha256Hex(data) {
  return bytesToHex(sha256Bytes(data));
}

export function ed25519PublicKey(privateKey32) {
  return ed25519.getPublicKey(privateKey32);
}

export function ed25519Sign(messageBytes, privateKey32) {
  return ed25519.sign(messageBytes, privateKey32);
}

export function ed25519Verify(signature64, messageBytes, publicKey32) {
  try {
    return ed25519.verify(signature64, messageBytes, publicKey32);
  } catch {
    return false;
  }
}

export function signJsonObject(body, privateKey32) {
  const bytes = utf8ToBytes(canonicalJson(body));
  return bytesToBase64(ed25519Sign(bytes, privateKey32));
}

export function verifyJsonObject(body, signatureB64, publicKeyB64) {
  try {
    const bytes = utf8ToBytes(canonicalJson(body));
    const sig = base64ToBytes(signatureB64);
    const pub = base64ToBytes(publicKeyB64);
    if (sig.length !== 64 || pub.length !== 32) return false;
    return ed25519Verify(sig, bytes, pub);
  } catch {
    return false;
  }
}

export function x25519PublicKey(privateKey32) {
  return x25519.getPublicKey(privateKey32);
}

export function x25519SharedSecret(privateKey32, remotePublicKey32) {
  return x25519.getSharedSecret(privateKey32, remotePublicKey32);
}

export const KDF_PROFILES = Object.freeze({
  // Standard desktop/browser profile (~64 MiB Argon2id)
  standard: Object.freeze({ m: 65536, t: 3, p: 1, dkLen: 32 }),
  // Lighter interactive profile (~16 MiB) for fast mobile unlock
  interactive: Object.freeze({ m: 16384, t: 2, p: 1, dkLen: 32 }),
  // Fast deterministic test profile (ONLY for automated unit tests)
  test: Object.freeze({ m: 1024, t: 1, p: 1, dkLen: 32 })
});

export async function derivePasswordKek(password, saltBytes, params = KDF_PROFILES.interactive) {
  if (typeof password !== 'string' || password.length < 4) {
    throw new Error('Password must be at least 4 characters');
  }
  return argon2idAsync(utf8ToBytes(password), saltBytes, {
    m: params.m,
    t: params.t,
    p: params.p,
    dkLen: params.dkLen || 32
  });
}

export async function aesGcmEncrypt(key32, plaintextBytes, { iv = randomBytes(12), aad = null } = {}) {
  const cryptoKey = await crypto.subtle.importKey('raw', key32, { name: 'AES-GCM' }, false, ['encrypt']);
  const algo = aad
    ? { name: 'AES-GCM', iv, additionalData: typeof aad === 'string' ? utf8ToBytes(aad) : aad }
    : { name: 'AES-GCM', iv };
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(algo, cryptoKey, plaintextBytes));
  return { iv, ciphertext };
}

export async function aesGcmDecrypt(key32, ivBytes, ciphertextBytes, { aad = null } = {}) {
  const cryptoKey = await crypto.subtle.importKey('raw', key32, { name: 'AES-GCM' }, false, ['decrypt']);
  const algo = aad
    ? { name: 'AES-GCM', iv: ivBytes, additionalData: typeof aad === 'string' ? utf8ToBytes(aad) : aad }
    : { name: 'AES-GCM', iv: ivBytes };
  return new Uint8Array(await crypto.subtle.decrypt(algo, cryptoKey, ciphertextBytes));
}

export function computeShortAuthString(sharedSecretBytes) {
  const digest = sha256Bytes(new Uint8Array([...sharedSecretBytes, ...utf8ToBytes('exopute-sas-v1')]));
  const num = ((digest[0] << 16) | (digest[1] << 8) | digest[2]) % 1_000_000;
  const padded = String(num).padStart(6, '0');
  return `${padded.slice(0, 3)}-${padded.slice(3)}`;
}
