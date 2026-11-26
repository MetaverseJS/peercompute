/**
 * @fileoverview Decentralized Friends Graph & CubeChat-Style Peer Content Hosting
 * (plan/eXoPute/05-friends-and-peer-content-hosting.md).
 *
 * Directly builds on PeerCompute's existing CubeChat 3D model sharing contracts:
 *   - `ArtifactManifest.js` (`peercompute.artifact.manifest.v1`, SHA-256 raw/dag-pb CIDv1)
 *   - Direct reference-only catalog queries (`/exopute/hosted-catalog/1.0.0`, modeled on
 *     `WorldGeneratedObjectNetwork` `/peercompute/world-generated-objects/3.0.0`)
 *   - Scoped visibility blockstore allowlists (`public`, `friends`, `network:<id>`) so
 *     private VFS files NEVER leak via Bitswap (`NotFoundError`)
 *   - Manifest-first inspection before payload block downloads
 *   - Friend co-hosting quotas, secondary signed provider proofs preserving original author
 *     Ed25519 signatures, swarm re-seeding, one-click unpin/purge, and Proof-of-Storage audits!
 */

import { CID } from 'multiformats/cid';
import * as rawCodec from 'multiformats/codecs/raw';
import { sha256 as multiformatsSha256 } from 'multiformats/hashes/sha2';
import {
  ARTIFACT_MANIFEST_SCHEMA,
  decodeArtifactManifest,
  encodeArtifactManifest
} from '../artifacts/ArtifactManifest.js';
import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  hmacSha256,
  randomBytes,
  sha256Hex,
  signJsonObject,
  utf8ToBytes,
  verifyJsonObject,
  x25519SharedSecret
} from './cryptoHelpers.js';

export const FRIENDS_STORAGE_KEY = 'exopute.friends.v1';
export const HOSTING_STORAGE_KEY = 'exopute.hosting.v1';
export const FRIEND_INVITE_SCHEMA = 'exopute.friend.invite.v1';
export const FRIEND_BOND_SCHEMA = 'exopute.friend.bond.v1';
export const HOSTED_CATALOG_SCHEMA = 'exopute.hosted-catalog.v1';
export const COHOST_PROVIDER_SCHEMA = 'exopute.cohost-provider.v1';

export const TRUST_TIERS = Object.freeze(['acquaintance', 'friend', 'close-friend', 'co-host']);

async function computeRawCid(bytes) {
  const digest = await multiformatsSha256.digest(bytes);
  return CID.createV1(rawCodec.code, digest).toString();
}

export function derivePairwiseFriendTopic(myFriendX25519Priv, friendX25519PubB64) {
  const shared = x25519SharedSecret(myFriendX25519Priv, base64ToBytes(friendX25519PubB64));
  const topic = 'exopute.fp.v1.' + bytesToHex(hmacSha256(shared, 'presence-v1')).slice(0, 24);
  return { sharedSecret: shared, topic };
}

export class FriendsAndHostingManager {
  constructor({ vaultManager, storage = null, maxTotalHostedBytes = 2 * 1024 ** 3 } = {}) {
    if (!vaultManager) throw new Error('FriendsAndHostingManager requires vaultManager');
    this.vault = vaultManager;
    this.storage = storage || vaultManager.storage;
    this.maxTotalHostedBytes = maxTotalHostedBytes;

    this.friends = new Map(); // identityPubKey -> friend record
    this.friendPresence = new Map(); // identityPubKey -> { online, path, activity, rttMs, lastSeenAt }
    this.ownedPackages = new Map(); // packageId -> { entry, manifestCid, manifestBytes, blockCids }
    this.coHostedPackages = new Map(); // packageId -> { entry, manifestCid, blockCids, bytes, pinnedAt, providerProof }
    this.blockStore = new Map(); // cid -> Uint8Array (ONLY published or co-hosted blocks; private VFS stays isolated!)
    this._listeners = new Set();
  }

  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emit(event = { kind: 'update' }) {
    for (const fn of this._listeners) {
      try { fn(event); } catch { /* observer only */ }
    }
  }

  async persistState() {
    const s = this.vault.getSession();
    const friendsPlain = utf8ToBytes(JSON.stringify([...this.friends.values()]));
    const fEnc = await aesGcmEncrypt(s.vaultMasterKey, friendsPlain, { aad: FRIENDS_STORAGE_KEY });
    this.storage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify({
      iv: bytesToBase64(fEnc.iv),
      ciphertext: bytesToBase64(fEnc.ciphertext)
    }));

    const hostingPlain = utf8ToBytes(JSON.stringify({
      owned: [...this.ownedPackages.values()].map((p) => ({
        entry: p.entry,
        manifestCid: p.manifestCid,
        blockCids: p.blockCids
      })),
      coHosted: [...this.coHostedPackages.values()].map((p) => ({
        entry: p.entry,
        manifestCid: p.manifestCid,
        blockCids: p.blockCids,
        bytes: p.bytes,
        pinnedAt: p.pinnedAt,
        providerProof: p.providerProof
      }))
    }));
    const hEnc = await aesGcmEncrypt(s.vaultMasterKey, hostingPlain, { aad: HOSTING_STORAGE_KEY });
    this.storage.setItem(HOSTING_STORAGE_KEY, JSON.stringify({
      iv: bytesToBase64(hEnc.iv),
      ciphertext: bytesToBase64(hEnc.ciphertext)
    }));
  }

  async loadPersistedState() {
    const s = this.vault.getSession();
    const rawFriends = this.storage.getItem(FRIENDS_STORAGE_KEY);
    if (rawFriends) {
      const env = JSON.parse(rawFriends);
      const plain = await aesGcmDecrypt(s.vaultMasterKey, base64ToBytes(env.iv), base64ToBytes(env.ciphertext), {
        aad: FRIENDS_STORAGE_KEY
      });
      this.friends.clear();
      for (const f of JSON.parse(bytesToUtf8(plain))) {
        this.friends.set(f.identityPubKey, f);
      }
    }
    this._emit({ kind: 'loaded' });
    return this.listFriends();
  }

  // --- Decentralized Friends Graph ---

  mintFriendLink({ originUrl = 'https://exopute.net/', expiresInMs = 7 * 24 * 60 * 60 * 1000 } = {}) {
    const s = this.vault.getSession();
    const inviteGuid = crypto.randomUUID();
    const oneTimeSecret = bytesToBase64Url(randomBytes(24));
    const cardBody = {
      schema: FRIEND_INVITE_SCHEMA,
      inviteGuid,
      identityPubKey: s.identityPubKeyB64,
      friendX25519PubKey: s.friendX25519PubB64,
      username: s.profile.username,
      issuedAt: Date.now(),
      expiresAt: Date.now() + expiresInMs
    };
    const card = {
      ...cardBody,
      signature: signJsonObject(cardBody, s.identitySignPriv)
    };
    const token = bytesToBase64Url(utf8ToBytes(JSON.stringify({ card, secret: oneTimeSecret })));
    const fragment = `#friend=v1.${token}`;
    return {
      inviteGuid,
      card,
      fragment,
      link: `${originUrl.replace(/#.*$/, '')}${fragment}`
    };
  }

  static parseFriendLink(linkOrFragment) {
    const raw = String(linkOrFragment || '');
    const idx = raw.indexOf('#friend=v1.');
    const token = idx >= 0 ? raw.slice(idx + '#friend=v1.'.length) : raw.replace(/^friend=v1\./, '');
    const payload = JSON.parse(bytesToUtf8(base64UrlToBytes(token)));
    const card = payload?.card;
    if (!card || card.schema !== FRIEND_INVITE_SCHEMA) throw new Error('Invalid friend invite card');
    if (Date.now() > card.expiresAt) throw new Error('Friend link expired');
    const { signature, ...body } = card;
    if (!verifyJsonObject(body, signature, card.identityPubKey)) {
      throw new Error('Friend invite signature verification failed');
    }
    return { card, secret: payload.secret };
  }

  async acceptFriendLink(linkOrFragment, { tier = 'friend' } = {}) {
    const s = this.vault.getSession();
    const { card } = FriendsAndHostingManager.parseFriendLink(linkOrFragment);
    if (card.identityPubKey === s.identityPubKeyB64) {
      throw new Error('Cannot add yourself as a friend');
    }
    const { topic } = derivePairwiseFriendTopic(s.friendX25519Priv, card.friendX25519PubKey);
    const bondBody = {
      schema: FRIEND_BOND_SCHEMA,
      inviteGuid: card.inviteGuid,
      fromIdentityPubKey: s.identityPubKeyB64,
      fromFriendX25519PubKey: s.friendX25519PubB64,
      fromUsername: s.profile.username,
      toIdentityPubKey: card.identityPubKey,
      bondedAt: Date.now()
    };
    const mutualBond = {
      ...bondBody,
      signature: signJsonObject(bondBody, s.identitySignPriv)
    };

    const record = {
      identityPubKey: card.identityPubKey,
      friendX25519PubKey: card.friendX25519PubKey,
      username: card.username,
      tier: TRUST_TIERS.includes(tier) ? tier : 'friend',
      pairTopic: topic,
      coHostQuotaBytes: 0,
      autoPinCoHost: false,
      allowEncryptedBackup: false,
      addedAt: Date.now()
    };
    this.friends.set(record.identityPubKey, record);
    await this.persistState();
    this._emit({ kind: 'friend-added', identityPubKey: record.identityPubKey });
    return { friend: record, mutualBond };
  }

  async completeFriendBond(mutualBond, { tier = 'friend' } = {}) {
    const s = this.vault.getSession();
    if (!mutualBond || mutualBond.schema !== FRIEND_BOND_SCHEMA) {
      throw new Error('Invalid friend bond record');
    }
    if (mutualBond.toIdentityPubKey !== s.identityPubKeyB64) {
      throw new Error('Friend bond recipient does not match local identity');
    }
    const { signature, ...body } = mutualBond;
    if (!verifyJsonObject(body, signature, mutualBond.fromIdentityPubKey)) {
      throw new Error('Friend bond Ed25519 signature failed verification');
    }
    const { topic } = derivePairwiseFriendTopic(s.friendX25519Priv, mutualBond.fromFriendX25519PubKey);
    const record = {
      identityPubKey: mutualBond.fromIdentityPubKey,
      friendX25519PubKey: mutualBond.fromFriendX25519PubKey,
      username: mutualBond.fromUsername,
      tier: TRUST_TIERS.includes(tier) ? tier : 'friend',
      pairTopic: topic,
      coHostQuotaBytes: 0,
      autoPinCoHost: false,
      allowEncryptedBackup: false,
      addedAt: Date.now()
    };
    this.friends.set(record.identityPubKey, record);
    await this.persistState();
    this._emit({ kind: 'friend-added', identityPubKey: record.identityPubKey });
    return record;
  }

  async setFriendCoHostQuota(friendIdentityPubKey, { maxBytes = 500 * 1024 * 1024, autoPin = true, allowEncryptedBackup = true } = {}) {
    const friend = this.friends.get(friendIdentityPubKey);
    if (!friend) throw new Error('Friend not found');
    friend.coHostQuotaBytes = Math.max(0, Math.floor(maxBytes));
    friend.autoPinCoHost = Boolean(autoPin);
    friend.allowEncryptedBackup = Boolean(allowEncryptedBackup);
    if (friend.coHostQuotaBytes > 0 && friend.tier === 'friend') {
      friend.tier = 'co-host';
    }
    await this.persistState();
    this._emit({ kind: 'friend-quota-updated', identityPubKey: friendIdentityPubKey });
    return friend;
  }

  async removeFriend(friendIdentityPubKey) {
    this.friends.delete(friendIdentityPubKey);
    this.friendPresence.delete(friendIdentityPubKey);
    for (const [pkgId, hosted] of [...this.coHostedPackages.entries()]) {
      if (hosted.entry.authorPubKey === friendIdentityPubKey) {
        await this.unpinAndPurge(pkgId);
      }
    }
    await this.persistState();
    this._emit({ kind: 'friend-removed', identityPubKey: friendIdentityPubKey });
  }

  updateFriendPresence(friendIdentityPubKey, { online = true, path = 'direct-webrtc', activity = '', rttMs = 0 } = {}) {
    if (!this.friends.has(friendIdentityPubKey)) return false;
    this.friendPresence.set(friendIdentityPubKey, {
      online,
      path,
      activity: String(activity || '').slice(0, 64),
      rttMs,
      lastSeenAt: Date.now()
    });
    this._emit({ kind: 'friend-presence', identityPubKey: friendIdentityPubKey });
    return true;
  }

  listFriends() {
    const now = Date.now();
    return [...this.friends.values()].map((f) => {
      const pres = this.friendPresence.get(f.identityPubKey);
      const online = Boolean(pres?.online && now - pres.lastSeenAt < 120_000);
      return {
        ...f,
        online,
        path: online ? (pres?.path || 'direct-webrtc') : 'offline',
        activity: pres?.activity || '',
        rttMs: pres?.rttMs ?? 0
      };
    });
  }

  // --- CubeChat-Style Peer Content Hosting ---

  /**
   * Publish one or more files (e.g. a folder, 3D `.glb` model bundle, media album, or static site)
   * using PeerCompute's canonical `peercompute.artifact.manifest.v1` + SHA-256 CIDv1 blocks.
   */
  async publishPackage({
    packageId = null,
    title,
    description = '',
    tags = [],
    files = [],
    visibility = 'friends',
    allowCoHosting = true
  } = {}) {
    const s = this.vault.getSession();
    if (!Array.isArray(files) || files.length === 0) {
      throw new Error('publishPackage requires at least one file');
    }
    const id = packageId || 'pkg_' + sha256Hex(randomBytes(8)).slice(0, 12);
    const prev = this.ownedPackages.get(id);

    const manifestFiles = [];
    const blockCids = [];
    let totalBytes = 0;

    for (const file of files) {
      const bytes = typeof file.content === 'string'
        ? utf8ToBytes(file.content)
        : (file.content instanceof Uint8Array ? file.content : new Uint8Array(file.content));
      const cid = await computeRawCid(bytes);
      this.blockStore.set(cid, new Uint8Array(bytes));
      blockCids.push(cid);
      totalBytes += bytes.length;
      manifestFiles.push({
        path: String(file.path).replace(/^\/+/, ''),
        cid,
        size: bytes.length,
        sha256: sha256Hex(bytes),
        mediaType: file.mediaType || 'application/octet-stream'
      });
    }

    const manifestInput = {
      schema: ARTIFACT_MANIFEST_SCHEMA,
      name: String(title || id).slice(0, 120),
      description: String(description || '').slice(0, 500),
      files: manifestFiles,
      provenance: {
        authorPubKey: s.identityPubKeyB64,
        authorUsername: s.profile.username,
        packageId: id,
        visibility
      }
    };
    const manifestBytes = encodeArtifactManifest(manifestInput);
    const manifestCid = await computeRawCid(manifestBytes);
    this.blockStore.set(manifestCid, manifestBytes);
    blockCids.push(manifestCid);

    const entryBody = {
      schema: HOSTED_CATALOG_SCHEMA,
      packageId: id,
      authorPubKey: s.identityPubKeyB64,
      authorUsername: s.profile.username,
      revision: (prev?.entry?.revision || 0) + 1,
      title: manifestInput.name,
      description: manifestInput.description,
      tags: (tags || []).map((t) => String(t).slice(0, 32)).slice(0, 12),
      artifactCid: manifestCid,
      totalBytes,
      fileCount: manifestFiles.length,
      visibility,
      allowCoHosting: Boolean(allowCoHosting),
      publishedAt: Date.now()
    };
    const entry = {
      ...entryBody,
      authorSignature: signJsonObject(entryBody, s.identitySignPriv)
    };

    const record = { entry, manifestCid, manifestBytes, blockCids };
    this.ownedPackages.set(id, record);
    await this.persistState();
    this._emit({ kind: 'package-published', packageId: id });
    return entry;
  }

  _canCallerSee(visibility, callerPubKey, callerNetworkIds = []) {
    if (visibility === 'public') return true;
    if (callerPubKey && this.vault.isUnlocked() && callerPubKey === this.vault.getSession().identityPubKeyB64) {
      return true;
    }
    if (visibility === 'friends') {
      return Boolean(callerPubKey && this.friends.has(callerPubKey));
    }
    if (typeof visibility === 'string' && visibility.startsWith('network:')) {
      const netId = visibility.slice('network:'.length);
      return Array.isArray(callerNetworkIds) && callerNetworkIds.includes(netId);
    }
    return false;
  }

  /**
   * Direct authenticated catalog query (modeled on CubeChat's `/peercompute/world-generated-objects/3.0.0`):
   * returns lightweight signed references ONLY (zero binary payloads!) filtered by visibility.
   */
  getCatalogForCaller({ callerPubKey = null, callerNetworkIds = [] } = {}) {
    const entries = [];
    for (const pkg of this.ownedPackages.values()) {
      if (this._canCallerSee(pkg.entry.visibility, callerPubKey, callerNetworkIds)) {
        entries.push({ ...pkg.entry, hostedBy: 'author' });
      }
    }
    for (const pkg of this.coHostedPackages.values()) {
      if (this._canCallerSee(pkg.entry.visibility, callerPubKey, callerNetworkIds)) {
        entries.push({ ...pkg.entry, hostedBy: 'co-host', providerProof: pkg.providerProof });
      }
    }
    return entries;
  }

  /**
   * Scoped visibility blockstore reader (modeled on `IpfsArtifactTransport._servingBlockstore()`):
   * returns block bytes ONLY if the CID belongs to an explicitly visible hosted package.
   * Private VFS blocks are never present in `blockStore` and unauthorized callers fail closed!
   */
  getScopedBlockForCaller(cid, { callerPubKey = null, callerNetworkIds = [] } = {}) {
    for (const pkg of [...this.ownedPackages.values(), ...this.coHostedPackages.values()]) {
      if (!pkg.blockCids.includes(cid)) continue;
      if (!this._canCallerSee(pkg.entry.visibility, callerPubKey, callerNetworkIds)) continue;
      const bytes = this.blockStore.get(cid);
      if (bytes) return new Uint8Array(bytes);
    }
    const err = new Error('Artifact block is not visible to caller');
    err.name = 'NotFoundError';
    throw err;
  }

  /**
   * Manifest-first inspection (modeled on `WorldGeneratedObjectPresenter` + `inspectPeerPackage`):
   * verifies author's Ed25519 signature, manifest CID integrity, and canonical schema BEFORE
   * downloading a single payload block!
   */
  static async inspectPackageManifest(catalogEntry, fetchBlockFn) {
    if (!catalogEntry || catalogEntry.schema !== HOSTED_CATALOG_SCHEMA) {
      throw new Error('Invalid hosted catalog entry');
    }
    const { authorSignature, hostedBy, providerProof, ...body } = catalogEntry;
    if (!verifyJsonObject(body, authorSignature, catalogEntry.authorPubKey)) {
      throw new Error('Hosted package author Ed25519 signature verification failed');
    }
    const manifestBytes = await fetchBlockFn(catalogEntry.artifactCid);
    const actualCid = await computeRawCid(manifestBytes);
    if (actualCid !== catalogEntry.artifactCid) {
      throw new Error('Manifest CID mismatch');
    }
    const manifest = decodeArtifactManifest(manifestBytes);
    if (manifest.provenance?.authorPubKey && manifest.provenance.authorPubKey !== catalogEntry.authorPubKey) {
      throw new Error('Manifest provenance author mismatch');
    }
    return { manifest, manifestBytes };
  }

  /**
   * Fetch and verify every file in a hosted package from an author OR secondary co-host.
   */
  static async fetchVerifiedPackage(catalogEntry, fetchBlockFn) {
    const { manifest, manifestBytes } = await FriendsAndHostingManager.inspectPackageManifest(catalogEntry, fetchBlockFn);
    const files = [];
    for (const f of manifest.files) {
      const bytes = await fetchBlockFn(f.cid);
      const actualCid = await computeRawCid(bytes);
      if (actualCid !== f.cid) {
        throw new Error(`Block CID mismatch for ${f.path}`);
      }
      if (f.sha256 && sha256Hex(bytes) !== f.sha256) {
        throw new Error(`File SHA-256 mismatch for ${f.path}`);
      }
      if (bytes.length !== f.size) {
        throw new Error(`File size mismatch for ${f.path}`);
      }
      files.push({ ...f, bytes });
    }
    return { entry: catalogEntry, manifest, manifestBytes, files };
  }

  /**
   * Host/pin a friend's published package inside their explicit `CoHostQuota` and issue a
   * secondary signed provider proof preserving the original author's signature — so peers can
   * still download verified content from you even while the author's browser is offline!
   */
  async coHostPackage(catalogEntry, fetchBlockFn) {
    const s = this.vault.getSession();
    const friend = this.friends.get(catalogEntry.authorPubKey);
    if (!friend) throw new Error('Co-hosting denied: author is not a mutual friend');
    if (!catalogEntry.allowCoHosting) throw new Error('Author disabled co-hosting for this package');
    if (friend.coHostQuotaBytes <= 0) {
      throw new Error(`Co-hosting denied: quota for ${friend.username} is 0 bytes`);
    }

    const usedByFriend = [...this.coHostedPackages.values()]
      .filter((p) => p.entry.authorPubKey === friend.identityPubKey && p.entry.packageId !== catalogEntry.packageId)
      .reduce((sum, p) => sum + p.bytes, 0);
    if (usedByFriend + catalogEntry.totalBytes > friend.coHostQuotaBytes) {
      throw new Error(`Co-host quota exceeded for ${friend.username} (${usedByFriend + catalogEntry.totalBytes} > ${friend.coHostQuotaBytes})`);
    }

    const verified = await FriendsAndHostingManager.fetchVerifiedPackage(catalogEntry, fetchBlockFn);
    const blockCids = [catalogEntry.artifactCid];
    this.blockStore.set(catalogEntry.artifactCid, verified.manifestBytes);
    for (const file of verified.files) {
      this.blockStore.set(file.cid, file.bytes);
      blockCids.push(file.cid);
    }

    const proofBody = {
      schema: COHOST_PROVIDER_SCHEMA,
      packageId: catalogEntry.packageId,
      artifactCid: catalogEntry.artifactCid,
      authorPubKey: catalogEntry.authorPubKey,
      coHostPubKey: s.identityPubKeyB64,
      coHostUsername: s.profile.username,
      issuedAt: Date.now()
    };
    const providerProof = {
      ...proofBody,
      signature: signJsonObject(proofBody, s.identitySignPriv)
    };

    const record = {
      entry: { ...catalogEntry },
      manifestCid: catalogEntry.artifactCid,
      blockCids,
      bytes: catalogEntry.totalBytes + verified.manifestBytes.length,
      pinnedAt: Date.now(),
      providerProof
    };
    this.coHostedPackages.set(catalogEntry.packageId, record);
    await this.persistState();
    this._emit({ kind: 'package-cohosted', packageId: catalogEntry.packageId });
    return record;
  }

  /**
   * Lightweight Proof-of-Storage challenge/verify for mutual encrypted backup swaps:
   * proves the co-host actually retains the requested block without re-downloading it.
   */
  answerStorageProofChallenge({ nonce, blockCid }) {
    const bytes = this.blockStore.get(blockCid);
    if (!bytes) throw new Error(`Block ${blockCid} not retained locally`);
    const nonceBytes = utf8ToBytes(String(nonce));
    const combined = new Uint8Array(nonceBytes.length + bytes.length);
    combined.set(nonceBytes, 0);
    combined.set(bytes, nonceBytes.length);
    return sha256Hex(combined);
  }

  static verifyStorageProof({ nonce, blockBytes, proofHex }) {
    const nonceBytes = utf8ToBytes(String(nonce));
    const combined = new Uint8Array(nonceBytes.length + blockBytes.length);
    combined.set(nonceBytes, 0);
    combined.set(blockBytes, nonceBytes.length);
    return sha256Hex(combined) === proofHex;
  }

  async unpinAndPurge(packageId) {
    const owned = this.ownedPackages.get(packageId);
    const coHosted = this.coHostedPackages.get(packageId);
    this.ownedPackages.delete(packageId);
    this.coHostedPackages.delete(packageId);

    const stillReferenced = new Set();
    for (const p of [...this.ownedPackages.values(), ...this.coHostedPackages.values()]) {
      for (const c of p.blockCids) stillReferenced.add(c);
    }
    for (const c of [...(owned?.blockCids || []), ...(coHosted?.blockCids || [])]) {
      if (!stillReferenced.has(c)) this.blockStore.delete(c);
    }
    await this.persistState();
    this._emit({ kind: 'package-purged', packageId });
    return Boolean(owned || coHosted);
  }

  getHostingSummary() {
    const totalCoHostedBytes = [...this.coHostedPackages.values()].reduce((s, p) => s + p.bytes, 0);
    return {
      owned: [...this.ownedPackages.values()].map((p) => p.entry),
      coHosted: [...this.coHostedPackages.values()].map((p) => ({
        ...p.entry,
        pinnedAt: p.pinnedAt,
        bytes: p.bytes,
        coHostPubKey: p.providerProof.coHostPubKey
      })),
      totalCoHostedBytes,
      maxTotalHostedBytes: this.maxTotalHostedBytes
    };
  }
}
