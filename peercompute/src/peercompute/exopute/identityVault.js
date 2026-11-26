/**
 * @fileoverview Encrypted localStorage Identity Vault (plan/eXoPute/03-encrypted-identity-vfs-sync.md).
 *
 * - Checksummed seed phrase -> 512-bit master root seed M
 * - Deterministic HKDF-SHA256 subkeys:
 *     * IdentitySignKey (Ed25519) — permanent root user identity
 *     * VaultMasterKey  (AES-256-GCM) — wraps VFS file keys & backups
 *     * SyncRendezvousKey (HMAC-SHA256) — private multi-browser self-backup topic
 *     * FriendKey (X25519) — pairwise friend presence & E2EE key agreement
 * - Per-browser certified DeviceWGKey (X25519) signed by IdentitySignKey so two
 *   simultaneously-online browsers never collide on the same WireGuard static key!
 * - Changeable username & password via Argon2id KEK re-wrapping in localStorage
 *   without ever rotating or invalidating the root identity or WireGuard certs.
 * - Live multi-browser cloning handshake with 6-digit Short Authentication String (SAS).
 */

import {
  KDF_PROFILES,
  aesGcmDecrypt,
  aesGcmEncrypt,
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  computeShortAuthString,
  derivePasswordKek,
  ed25519PublicKey,
  generateSeedPhrase,
  hexToBytes,
  hkdfSha256,
  hmacSha256,
  randomBytes,
  seedPhraseToMasterSeed,
  signJsonObject,
  utf8ToBytes,
  verifyJsonObject,
  x25519PublicKey,
  x25519SharedSecret,
  zeroBytes
} from './cryptoHelpers.js';

export const VAULT_STORAGE_KEY = 'exopute.vault.v1';
export const VAULT_SCHEMA = 'exopute.vault.v1';
export const PROFILE_SCHEMA = 'exopute.profile.v1';
export const DEVICE_CERT_SCHEMA = 'exopute.device-cert.v1';
export const PAIR_OFFER_SCHEMA = 'exopute.pair-offer.v1';

export function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: (k) => { store.delete(String(k)); },
    keys: () => [...store.keys()]
  };
}

function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof globalThis.localStorage !== 'undefined') return globalThis.localStorage;
  return createMemoryStorage();
}

export function deriveIdentitySubkeys(masterSeed64) {
  if (!(masterSeed64 instanceof Uint8Array) || masterSeed64.length < 32) {
    throw new RangeError('masterSeed must be at least 32 bytes');
  }
  const identitySignPriv = hkdfSha256(masterSeed64, 'exopute/identity/ed25519/v1', 32);
  const identitySignPub = ed25519PublicKey(identitySignPriv);
  const vaultMasterKey = hkdfSha256(masterSeed64, 'exopute/vault/aes-256-gcm/v1', 32);
  const syncRendezvousKey = hkdfSha256(masterSeed64, 'exopute/sync/rendezvous/v1', 32);
  const friendX25519Priv = hkdfSha256(masterSeed64, 'exopute/friends/x25519/v1', 32);
  const friendX25519Pub = x25519PublicKey(friendX25519Priv);
  const selfSyncTopic = 'exopute.selfsync.v1.' + bytesToHex(hmacSha256(syncRendezvousKey, 'self-sync-v1')).slice(0, 24);

  return {
    identitySignPriv,
    identitySignPub,
    identityPubKeyB64: bytesToBase64(identitySignPub),
    identityFingerprint: bytesToHex(identitySignPub).slice(0, 16),
    vaultMasterKey,
    syncRendezvousKey,
    selfSyncTopic,
    friendX25519Priv,
    friendX25519Pub,
    friendX25519PubB64: bytesToBase64(friendX25519Pub)
  };
}

export function verifyDeviceCert(cert) {
  if (!cert || cert.schema !== DEVICE_CERT_SCHEMA) return false;
  const { signature, ...body } = cert;
  return verifyJsonObject(body, signature, body.identityPubKey);
}

export function verifyProfileRecord(profile) {
  if (!profile || profile.schema !== PROFILE_SCHEMA) return false;
  const { signature, ...body } = profile;
  return verifyJsonObject(body, signature, body.identityPubKey);
}

export class IdentityVaultManager {
  constructor({ storage = null, storageKey = VAULT_STORAGE_KEY, kdfProfile = KDF_PROFILES.interactive, deviceName = '' } = {}) {
    this.storage = resolveStorage(storage);
    this.storageKey = storageKey;
    this.kdfProfile = kdfProfile;
    this.defaultDeviceName = deviceName || 'browser-' + bytesToHex(randomBytes(3));
    this._session = null;
    this._listeners = new Set();
  }

  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emit() {
    const snap = this.getPublicState();
    for (const fn of this._listeners) {
      try { fn(snap); } catch { /* observer only */ }
    }
  }

  hasVault() {
    return Boolean(this.storage.getItem(this.storageKey));
  }

  readEnvelope() {
    const raw = this.storage.getItem(this.storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.schema !== VAULT_SCHEMA) {
      throw new Error('Unsupported or corrupt vault envelope');
    }
    return parsed;
  }

  isUnlocked() {
    return this._session !== null;
  }

  getSession() {
    if (!this._session) throw new Error('Identity vault is locked');
    return this._session;
  }

  getPublicState() {
    const env = this.hasVault() ? this.readEnvelope() : null;
    return {
      hasVault: Boolean(env),
      unlocked: this.isUnlocked(),
      username: this._session?.profile?.username || env?.username || '',
      identityPubKey: this._session?.identityPubKeyB64 || env?.identityPubKey || '',
      identityFingerprint: this._session?.identityFingerprint || (env?.identityPubKey ? bytesToHex(base64ToBytes(env.identityPubKey)).slice(0, 16) : ''),
      deviceId: this._session?.deviceId || env?.deviceId || '',
      deviceName: this._session?.deviceName || env?.deviceName || '',
      deviceWGPubKeyHex: this._session ? bytesToHex(this._session.deviceWGPub) : '',
      profileRevision: this._session?.profile?.revision ?? env?.profileRevision ?? 0,
      selfSyncTopic: this._session?.selfSyncTopic || ''
    };
  }

  async _sealAndStore({
    vaultId,
    username,
    password,
    masterSeed,
    deviceId,
    deviceName,
    deviceWGPriv,
    profileRevision,
    createdAt
  }) {
    const subkeys = deriveIdentitySubkeys(masterSeed);
    const salt = randomBytes(16);
    const kek = await derivePasswordKek(password, salt, this.kdfProfile);
    const aad = `${VAULT_SCHEMA}|${vaultId}`;
    const secretPayload = utf8ToBytes(JSON.stringify({
      masterSeedHex: bytesToHex(masterSeed),
      deviceWGPrivHex: bytesToHex(deviceWGPriv),
      createdAt
    }));
    const { iv, ciphertext } = await aesGcmEncrypt(kek, secretPayload, { aad });
    zeroBytes(kek);
    zeroBytes(secretPayload);

    const profileBody = {
      schema: PROFILE_SCHEMA,
      identityPubKey: subkeys.identityPubKeyB64,
      friendX25519PubKey: subkeys.friendX25519PubB64,
      username: String(username).trim().slice(0, 48),
      revision: profileRevision,
      updatedAt: Date.now()
    };
    const profile = {
      ...profileBody,
      signature: signJsonObject(profileBody, subkeys.identitySignPriv)
    };

    const deviceWGPub = x25519PublicKey(deviceWGPriv);
    const deviceCertBody = {
      schema: DEVICE_CERT_SCHEMA,
      identityPubKey: subkeys.identityPubKeyB64,
      deviceId,
      deviceName,
      deviceWGPubKeyHex: bytesToHex(deviceWGPub),
      issuedAt: Date.now()
    };
    const deviceCert = {
      ...deviceCertBody,
      signature: signJsonObject(deviceCertBody, subkeys.identitySignPriv)
    };

    const envelope = {
      schema: VAULT_SCHEMA,
      vaultId,
      username: profile.username,
      identityPubKey: subkeys.identityPubKeyB64,
      deviceId,
      deviceName,
      kdf: {
        alg: 'argon2id',
        salt: bytesToBase64(salt),
        m: this.kdfProfile.m,
        t: this.kdfProfile.t,
        p: this.kdfProfile.p
      },
      cipher: 'AES-256-GCM',
      iv: bytesToBase64(iv),
      aad,
      wrappedSecret: bytesToBase64(ciphertext),
      profile,
      deviceCert,
      profileRevision: profile.revision,
      updatedAt: profile.updatedAt
    };

    this.storage.setItem(this.storageKey, JSON.stringify(envelope));

    this._setSession({
      vaultId,
      masterSeed: new Uint8Array(masterSeed),
      deviceId,
      deviceName,
      deviceWGPriv: new Uint8Array(deviceWGPriv),
      deviceWGPub,
      deviceCert,
      profile,
      createdAt,
      ...subkeys
    });
    return envelope;
  }

  _setSession(nextSession) {
    this._zeroSession();
    this._session = nextSession;
    this._emit();
  }

  _zeroSession() {
    if (!this._session) return;
    zeroBytes(this._session.masterSeed);
    zeroBytes(this._session.identitySignPriv);
    zeroBytes(this._session.vaultMasterKey);
    zeroBytes(this._session.syncRendezvousKey);
    zeroBytes(this._session.friendX25519Priv);
    zeroBytes(this._session.deviceWGPriv);
    this._session = null;
  }

  async createVault({ username, password, seedPhrase = null, passphrase = '', deviceName = null } = {}) {
    const cleanUser = String(username || '').trim();
    if (!cleanUser) throw new Error('Username is required');
    const mnemonic = seedPhrase ? String(seedPhrase).trim() : generateSeedPhrase(128);
    const masterSeed = await seedPhraseToMasterSeed(mnemonic, passphrase);
    const vaultId = 'vault_' + bytesToHex(randomBytes(8));
    const deviceId = 'dev_' + bytesToHex(randomBytes(6));
    const deviceWGPriv = randomBytes(32);
    const createdAt = Date.now();
    try {
      const envelope = await this._sealAndStore({
        vaultId,
        username: cleanUser,
        password,
        masterSeed,
        deviceId,
        deviceName: deviceName || this.defaultDeviceName,
        deviceWGPriv,
        profileRevision: 1,
        createdAt
      });
      return { seedPhrase: mnemonic, envelope, state: this.getPublicState() };
    } finally {
      zeroBytes(masterSeed);
      zeroBytes(deviceWGPriv);
    }
  }

  async unlockVault({ password } = {}) {
    const env = this.readEnvelope();
    if (!env) throw new Error('No vault found in localStorage');
    const salt = base64ToBytes(env.kdf.salt);
    const kek = await derivePasswordKek(password, salt, {
      m: env.kdf.m,
      t: env.kdf.t,
      p: env.kdf.p,
      dkLen: 32
    });
    let plainBytes;
    try {
      plainBytes = await aesGcmDecrypt(kek, base64ToBytes(env.iv), base64ToBytes(env.wrappedSecret), {
        aad: env.aad
      });
    } catch {
      throw new Error('Incorrect password or corrupted vault envelope');
    } finally {
      zeroBytes(kek);
    }

    const secret = JSON.parse(bytesToUtf8(plainBytes));
    zeroBytes(plainBytes);
    const masterSeed = hexToBytes(secret.masterSeedHex);
    const deviceWGPriv = hexToBytes(secret.deviceWGPrivHex);
    const subkeys = deriveIdentitySubkeys(masterSeed);
    if (subkeys.identityPubKeyB64 !== env.identityPubKey) {
      zeroBytes(masterSeed);
      zeroBytes(deviceWGPriv);
      throw new Error('Vault envelope identity mismatch');
    }
    const deviceWGPub = x25519PublicKey(deviceWGPriv);

    this._setSession({
      vaultId: env.vaultId,
      masterSeed,
      deviceId: env.deviceId,
      deviceName: env.deviceName || this.defaultDeviceName,
      deviceWGPriv,
      deviceWGPub,
      deviceCert: env.deviceCert,
      profile: env.profile,
      createdAt: secret.createdAt || env.updatedAt,
      ...subkeys
    });
    return this.getPublicState();
  }

  lockVault() {
    this._zeroSession();
    this._emit();
  }

  async changePassword({ currentPassword, newPassword } = {}) {
    const env = this.readEnvelope();
    if (!env) throw new Error('No vault found');
    // Always verify currentPassword before re-wrapping
    await this.unlockVault({ password: currentPassword });
    const s = this.getSession();
    const snapshotSeed = new Uint8Array(s.masterSeed);
    const snapshotWG = new Uint8Array(s.deviceWGPriv);
    try {
      await this._sealAndStore({
        vaultId: s.vaultId,
        username: s.profile.username,
        password: newPassword,
        masterSeed: snapshotSeed,
        deviceId: s.deviceId,
        deviceName: s.deviceName,
        deviceWGPriv: snapshotWG,
        profileRevision: s.profile.revision,
        createdAt: s.createdAt
      });
      return this.getPublicState();
    } finally {
      zeroBytes(snapshotSeed);
      zeroBytes(snapshotWG);
    }
  }

  changeUsername(newUsername) {
    const s = this.getSession();
    const clean = String(newUsername || '').trim().slice(0, 48);
    if (!clean) throw new Error('Username cannot be empty');
    const env = this.readEnvelope();
    const nextRev = (s.profile?.revision || 0) + 1;
    const profileBody = {
      schema: PROFILE_SCHEMA,
      identityPubKey: s.identityPubKeyB64,
      friendX25519PubKey: s.friendX25519PubB64,
      username: clean,
      revision: nextRev,
      updatedAt: Date.now()
    };
    const signedProfile = {
      ...profileBody,
      signature: signJsonObject(profileBody, s.identitySignPriv)
    };
    s.profile = signedProfile;
    env.username = clean;
    env.profile = signedProfile;
    env.profileRevision = nextRev;
    env.updatedAt = signedProfile.updatedAt;
    this.storage.setItem(this.storageKey, JSON.stringify(env));
    this._emit();
    return signedProfile;
  }

  async recoverFromSeedPhrase({ seedPhrase, passphrase = '', username, newPassword, deviceName = null } = {}) {
    return this.createVault({
      username,
      password: newPassword,
      seedPhrase,
      passphrase,
      deviceName: deviceName || this.defaultDeviceName
    });
  }

  signRecord(body) {
    const s = this.getSession();
    return signJsonObject(body, s.identitySignPriv);
  }

  /**
   * Step 1 (Source Browser A): Create a short-lived one-time pairing offer link/code
   * to clone identity + networks + VFS to a second browser without retyping seed words.
   */
  createDevicePairingOffer({ originUrl = 'https://exopute.net/', ttlMs = 5 * 60 * 1000 } = {}) {
    const s = this.getSession();
    const pairId = crypto.randomUUID();
    const ephPriv = randomBytes(32);
    const ephPub = x25519PublicKey(ephPriv);
    const expiresAt = Date.now() + ttlMs;
    const offerBody = {
      schema: PAIR_OFFER_SCHEMA,
      pairId,
      identityPubKey: s.identityPubKeyB64,
      sourceDeviceId: s.deviceId,
      sourceEphPubB64: bytesToBase64(ephPub),
      expiresAt
    };
    const offer = {
      ...offerBody,
      signature: signJsonObject(offerBody, s.identitySignPriv)
    };
    const fragment = `#pair=v1.${bytesToBase64Url(utf8ToBytes(JSON.stringify(offer)))}`;
    const link = `${originUrl.replace(/#.*$/, '')}${fragment}`;
    return {
      pairId,
      offer,
      fragment,
      link,
      _ephemeralPriv: ephPriv
    };
  }

  /**
   * Step 2 (Target Browser B): Parse pairing offer and derive a shared X25519 key + 6-digit SAS.
   */
  static beginDevicePairingAccept(linkOrFragment) {
    const raw = String(linkOrFragment || '');
    const idx = raw.indexOf('#pair=v1.');
    const token = idx >= 0 ? raw.slice(idx + '#pair=v1.'.length) : raw.replace(/^pair=v1\./, '');
    const offer = JSON.parse(bytesToUtf8(base64UrlToBytes(token)));
    if (!offer || offer.schema !== PAIR_OFFER_SCHEMA) throw new Error('Invalid pairing offer');
    if (Date.now() > offer.expiresAt) throw new Error('Pairing offer expired');
    const { signature, ...body } = offer;
    if (!verifyJsonObject(body, signature, offer.identityPubKey)) {
      throw new Error('Pairing offer signature verification failed');
    }
    const targetEphPriv = randomBytes(32);
    const targetEphPub = x25519PublicKey(targetEphPriv);
    const shared = x25519SharedSecret(targetEphPriv, base64ToBytes(offer.sourceEphPubB64));
    const sasCode = computeShortAuthString(shared);
    return {
      pairId: offer.pairId,
      offer,
      targetEphPubB64: bytesToBase64(targetEphPub),
      sasCode,
      _sharedSecret: shared,
      _targetEphPriv: targetEphPriv
    };
  }

  /**
   * Step 3 (Source Browser A): After user visually confirms the 6-digit SAS matches on both
   * screens, seal the masterSeed + profile + extra state bundle for Browser B.
   */
  async sealDeviceCloneBundle(pendingOffer, targetEphPubB64, { extraState = {} } = {}) {
    const s = this.getSession();
    const shared = x25519SharedSecret(pendingOffer._ephemeralPriv, base64ToBytes(targetEphPubB64));
    const sasCode = computeShortAuthString(shared);
    const transportKey = hkdfSha256(shared, `exopute/device-clone/${pendingOffer.pairId}`, 32);
    const payload = utf8ToBytes(JSON.stringify({
      masterSeedHex: bytesToHex(s.masterSeed),
      profile: s.profile,
      extraState
    }));
    const { iv, ciphertext } = await aesGcmEncrypt(transportKey, payload, { aad: pendingOffer.pairId });
    zeroBytes(shared);
    zeroBytes(transportKey);
    zeroBytes(payload);
    return {
      pairId: pendingOffer.pairId,
      sasCode,
      ivB64: bytesToBase64(iv),
      ciphertextB64: bytesToBase64(ciphertext)
    };
  }

  /**
   * Step 4 (Target Browser B): Decrypt sealed clone bundle and save into Browser B's own
   * localStorage vault with Browser B's chosen local password + fresh DeviceWGKey!
   */
  async completeDeviceClone(pendingAccept, sealedBundle, { newPassword, deviceName = null } = {}) {
    if (pendingAccept.pairId !== sealedBundle.pairId) {
      throw new Error('Pairing session ID mismatch');
    }
    const transportKey = hkdfSha256(pendingAccept._sharedSecret, `exopute/device-clone/${pendingAccept.pairId}`, 32);
    const plain = await aesGcmDecrypt(
      transportKey,
      base64ToBytes(sealedBundle.ivB64),
      base64ToBytes(sealedBundle.ciphertextB64),
      { aad: pendingAccept.pairId }
    );
    zeroBytes(transportKey);
    zeroBytes(pendingAccept._sharedSecret);
    zeroBytes(pendingAccept._targetEphPriv);

    const cloned = JSON.parse(bytesToUtf8(plain));
    zeroBytes(plain);
    const masterSeed = hexToBytes(cloned.masterSeedHex);
    const deviceWGPriv = randomBytes(32);
    try {
      await this._sealAndStore({
        vaultId: 'vault_' + bytesToHex(randomBytes(8)),
        username: cloned.profile?.username || 'user',
        password: newPassword,
        masterSeed,
        deviceId: 'dev_' + bytesToHex(randomBytes(6)),
        deviceName: deviceName || this.defaultDeviceName,
        deviceWGPriv,
        profileRevision: cloned.profile?.revision || 1,
        createdAt: Date.now()
      });
      return { state: this.getPublicState(), extraState: cloned.extraState || {} };
    } finally {
      zeroBytes(masterSeed);
      zeroBytes(deviceWGPriv);
    }
  }
}
