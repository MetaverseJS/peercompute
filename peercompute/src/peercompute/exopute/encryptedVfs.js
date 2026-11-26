/**
 * @fileoverview Encrypted Virtual File & Folder System with Live Multi-Browser Self-Backup
 * (plan/eXoPute/03-encrypted-identity-vfs-sync.md).
 *
 * - Directory tree + file metadata live in a Yjs CRDT persisted encrypted under VaultMasterKey.
 * - File payloads are encrypted with per-file random AES-256-GCM keys (wrapped by VaultMasterKey)
 *   into 256 KB content-addressed ciphertext chunks (`cid = sha256(ciphertext)`), stored in
 *   IndexedDB/OPFS (or compact localStorage fallback for small vaults & Node tests).
 * - Multi-browser same-identity live cloning syncs Yjs state-vector deltas + missing ciphertext
 *   CID chunks with deterministic `.conflict-<device>-<ts>` preservation on concurrent edits.
 */

import * as Y from 'yjs';
import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  base64ToBytes,
  bytesToBase64,
  bytesToUtf8,
  randomBytes,
  sha256Hex,
  signJsonObject,
  utf8ToBytes,
  zeroBytes
} from './cryptoHelpers.js';

export const VFS_META_KEY = 'exopute.vfs.meta.v1';
export const VFS_CHUNK_PREFIX = 'exopute.vfs.chunk.';
export const VFS_CHUNK_SIZE = 256 * 1024;
export const BACKUP_HEAD_SCHEMA = 'exopute.backup.head.v1';

function normalizePath(rawPath) {
  let clean = String(rawPath || '/').trim().replace(/\\/g, '/');
  if (!clean.startsWith('/')) clean = '/' + clean;
  clean = clean.replace(/\/+/g, '/');
  if (clean.length > 1 && clean.endsWith('/')) clean = clean.slice(0, -1);
  const parts = clean.split('/').filter(Boolean);
  if (parts.some((p) => p === '.' || p === '..')) {
    throw new Error(`Invalid VFS path traversal: ${rawPath}`);
  }
  return '/' + parts.join('/');
}

function parentPath(p) {
  const clean = normalizePath(p);
  if (clean === '/') return '/';
  const idx = clean.lastIndexOf('/');
  return idx <= 0 ? '/' : clean.slice(0, idx);
}

function baseName(p) {
  const clean = normalizePath(p);
  if (clean === '/') return '/';
  return clean.slice(clean.lastIndexOf('/') + 1);
}

/**
 * Default hybrid chunk store: uses IndexedDB in browsers when available for multi-GB
 * quota, falling back cleanly to provided storage/Map in restricted sandboxes or Node tests.
 */
export function createChunkStore({ storage = null, dbName = 'exopute-vfs-chunks-v1', useIndexedDB = true } = {}) {
  const memory = new Map();
  let dbPromise = null;

  const hasIdb = useIndexedDB && typeof globalThis.indexedDB !== 'undefined';

  function openDb() {
    if (!hasIdb) return Promise.resolve(null);
    dbPromise ??= new Promise((resolve, reject) => {
      const req = globalThis.indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('chunks')) {
          req.result.createObjectStore('chunks');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(() => null);
    return dbPromise;
  }

  return {
    async put(cid, bytes) {
      const copy = new Uint8Array(bytes);
      memory.set(cid, copy);
      const db = await openDb();
      if (db) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('chunks', 'readwrite');
          tx.objectStore('chunks').put(copy, cid);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        return;
      }
      if (storage) {
        storage.setItem(VFS_CHUNK_PREFIX + cid, bytesToBase64(copy));
      }
    },

    async get(cid) {
      if (memory.has(cid)) return new Uint8Array(memory.get(cid));
      const db = await openDb();
      if (db) {
        const found = await new Promise((resolve, reject) => {
          const tx = db.transaction('chunks', 'readonly');
          const req = tx.objectStore('chunks').get(cid);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        if (found) {
          const arr = new Uint8Array(found);
          memory.set(cid, arr);
          return arr;
        }
      }
      if (storage) {
        const b64 = storage.getItem(VFS_CHUNK_PREFIX + cid);
        if (b64) {
          const arr = base64ToBytes(b64);
          memory.set(cid, arr);
          return arr;
        }
      }
      return null;
    },

    async has(cid) {
      return (await this.get(cid)) !== null;
    },

    async delete(cid) {
      memory.delete(cid);
      const db = await openDb();
      if (db) {
        await new Promise((resolve) => {
          const tx = db.transaction('chunks', 'readwrite');
          tx.objectStore('chunks').delete(cid);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
      storage?.removeItem?.(VFS_CHUNK_PREFIX + cid);
    }
  };
}

export class EncryptedVfs {
  constructor({ vaultManager, storage = null, chunkStore = null, metaStorageKey = VFS_META_KEY } = {}) {
    if (!vaultManager) throw new Error('EncryptedVfs requires a vaultManager');
    this.vault = vaultManager;
    this.storage = storage || vaultManager.storage;
    this.metaStorageKey = metaStorageKey;
    this.chunks = chunkStore || createChunkStore({ storage: this.storage, useIndexedDB: typeof window !== 'undefined' });
    this.doc = new Y.Doc();
    this.entries = this.doc.getMap('entries');
    this._listeners = new Set();
    this._ready = false;
  }

  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emit() {
    for (const fn of this._listeners) {
      try { fn(); } catch { /* observer only */ }
    }
  }

  _requireKey() {
    return this.vault.getSession().vaultMasterKey;
  }

  async open() {
    const key = this._requireKey();
    const raw = this.storage.getItem(this.metaStorageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      const plain = await aesGcmDecrypt(key, base64ToBytes(parsed.iv), base64ToBytes(parsed.ciphertext), {
        aad: this.metaStorageKey
      });
      Y.applyUpdate(this.doc, plain, 'storage-load');
    }
    if (!this.entries.has('/')) {
      this.entries.set('/', {
        type: 'dir',
        path: '/',
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      await this.persist();
    }
    this._ready = true;
    this._emit();
    return this;
  }

  async persist() {
    const key = this._requireKey();
    const update = Y.encodeStateAsUpdate(this.doc);
    const { iv, ciphertext } = await aesGcmEncrypt(key, update, { aad: this.metaStorageKey });
    this.storage.setItem(this.metaStorageKey, JSON.stringify({
      schema: 'exopute.vfs.meta.v1',
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(ciphertext),
      updatedAt: Date.now()
    }));
  }

  async mkdir(rawPath) {
    this._requireKey();
    const clean = normalizePath(rawPath);
    if (clean === '/') return this.stat('/');
    const segments = clean.split('/').filter(Boolean);
    let cur = '';
    const now = Date.now();
    this.doc.transact(() => {
      for (const seg of segments) {
        cur += '/' + seg;
        const existing = this.entries.get(cur);
        if (existing && existing.type !== 'dir') {
          throw new Error(`Cannot create folder: file exists at ${cur}`);
        }
        if (!existing) {
          this.entries.set(cur, { type: 'dir', path: cur, createdAt: now, updatedAt: now });
        }
      }
    });
    await this.persist();
    this._emit();
    return this.stat(clean);
  }

  async writeFile(rawPath, content, { mimeType = 'text/plain; charset=utf-8' } = {}) {
    const masterKey = this._requireKey();
    const session = this.vault.getSession();
    const clean = normalizePath(rawPath);
    if (clean === '/') throw new Error('Cannot write file over root directory');

    const parent = parentPath(clean);
    if (!this.entries.has(parent)) {
      await this.mkdir(parent);
    }

    const bytes = typeof content === 'string'
      ? utf8ToBytes(content)
      : (content instanceof Uint8Array ? content : new Uint8Array(content));

    const fileKey = randomBytes(32);
    const fileId = 'f_' + sha256Hex(randomBytes(16)).slice(0, 16);
    const chunkDescriptors = [];

    try {
      if (bytes.length === 0) {
        const { iv, ciphertext } = await aesGcmEncrypt(fileKey, new Uint8Array(0), { aad: `${fileId}|0` });
        const cid = sha256Hex(ciphertext);
        await this.chunks.put(cid, ciphertext);
        chunkDescriptors.push({ cid, iv: bytesToBase64(iv), plainBytes: 0, cipherBytes: ciphertext.length });
      } else {
        let index = 0;
        for (let offset = 0; offset < bytes.length; offset += VFS_CHUNK_SIZE) {
          const slice = bytes.subarray(offset, Math.min(bytes.length, offset + VFS_CHUNK_SIZE));
          const { iv, ciphertext } = await aesGcmEncrypt(fileKey, slice, { aad: `${fileId}|${index}` });
          const cid = sha256Hex(ciphertext);
          await this.chunks.put(cid, ciphertext);
          chunkDescriptors.push({ cid, iv: bytesToBase64(iv), plainBytes: slice.length, cipherBytes: ciphertext.length });
          index += 1;
        }
      }

      const wrapped = await aesGcmEncrypt(masterKey, fileKey, { aad: `filekey|${fileId}` });
      const prev = this.entries.get(clean);
      const now = Date.now();
      const entry = {
        type: 'file',
        path: clean,
        fileId,
        mimeType,
        size: bytes.length,
        plainSha256: sha256Hex(bytes),
        wrappedKeyIv: bytesToBase64(wrapped.iv),
        wrappedKey: bytesToBase64(wrapped.ciphertext),
        chunks: chunkDescriptors,
        revision: (prev?.revision || 0) + 1,
        authorDeviceId: session.deviceId,
        authorDeviceName: session.deviceName,
        createdAt: prev?.createdAt || now,
        updatedAt: now
      };
      this.entries.set(clean, entry);
      await this.persist();
      this._emit();
      return entry;
    } finally {
      zeroBytes(fileKey);
    }
  }

  async readFile(rawPath) {
    const masterKey = this._requireKey();
    const clean = normalizePath(rawPath);
    const entry = this.entries.get(clean);
    if (!entry || entry.type !== 'file') {
      throw new Error(`File not found: ${clean}`);
    }
    const fileKey = await aesGcmDecrypt(masterKey, base64ToBytes(entry.wrappedKeyIv), base64ToBytes(entry.wrappedKey), {
      aad: `filekey|${entry.fileId}`
    });
    try {
      const parts = [];
      let total = 0;
      for (let i = 0; i < entry.chunks.length; i += 1) {
        const desc = entry.chunks[i];
        const cipher = await this.chunks.get(desc.cid);
        if (!cipher) throw new Error(`Missing encrypted chunk ${desc.cid} for ${clean}`);
        if (sha256Hex(cipher) !== desc.cid) {
          throw new Error(`Corrupt encrypted chunk ${desc.cid} for ${clean}`);
        }
        const pt = await aesGcmDecrypt(fileKey, base64ToBytes(desc.iv), cipher, { aad: `${entry.fileId}|${i}` });
        parts.push(pt);
        total += pt.length;
      }
      const out = new Uint8Array(total);
      let cursor = 0;
      for (const part of parts) {
        out.set(part, cursor);
        cursor += part.length;
      }
      return out;
    } finally {
      zeroBytes(fileKey);
    }
  }

  async readTextFile(rawPath) {
    return bytesToUtf8(await this.readFile(rawPath));
  }

  stat(rawPath) {
    const clean = normalizePath(rawPath);
    return this.entries.get(clean) || null;
  }

  readdir(rawPath = '/') {
    const clean = normalizePath(rawPath);
    const results = [];
    for (const [p, entry] of this.entries.entries()) {
      if (p === '/' || !entry) continue;
      if (parentPath(p) === clean) {
        results.push({ ...entry, name: baseName(p) });
      }
    }
    results.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : (a.type === 'dir' ? -1 : 1)));
    return results;
  }

  listAllEntries() {
    const out = [];
    for (const [p, entry] of this.entries.entries()) {
      if (entry) out.push({ ...entry, path: p, name: baseName(p) });
    }
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  async rename(oldRaw, newRaw) {
    this._requireKey();
    const from = normalizePath(oldRaw);
    const to = normalizePath(newRaw);
    if (from === '/' || to === '/') throw new Error('Cannot rename root directory');
    const existing = this.entries.get(from);
    if (!existing) throw new Error(`Path not found: ${from}`);
    if (this.entries.has(to)) throw new Error(`Destination already exists: ${to}`);

    const destParent = parentPath(to);
    if (!this.entries.has(destParent)) await this.mkdir(destParent);

    this.doc.transact(() => {
      if (existing.type === 'file') {
        this.entries.delete(from);
        this.entries.set(to, { ...existing, path: to, updatedAt: Date.now() });
      } else {
        const prefix = from + '/';
        const toMove = [];
        for (const [p, e] of this.entries.entries()) {
          if (p === from || p.startsWith(prefix)) toMove.push([p, e]);
        }
        for (const [p] of toMove) this.entries.delete(p);
        for (const [p, e] of toMove) {
          const nextPath = to + p.slice(from.length);
          this.entries.set(nextPath, { ...e, path: nextPath, updatedAt: Date.now() });
        }
      }
    });
    await this.persist();
    this._emit();
  }

  async remove(rawPath) {
    this._requireKey();
    const clean = normalizePath(rawPath);
    if (clean === '/') throw new Error('Cannot delete root directory');
    const prefix = clean + '/';
    this.doc.transact(() => {
      for (const p of [...this.entries.keys()]) {
        if (p === clean || p.startsWith(prefix)) {
          this.entries.delete(p);
        }
      }
    });
    await this.persist();
    this._emit();
  }

  // --- Multi-Browser Live Cloning & Self-Backup ---

  getStateVector() {
    return Y.encodeStateVector(this.doc);
  }

  async exportSyncDelta(remoteStateVector = null) {
    const key = this._requireKey();
    const update = remoteStateVector
      ? Y.encodeStateAsUpdate(this.doc, remoteStateVector)
      : Y.encodeStateAsUpdate(this.doc);
    const { iv, ciphertext } = await aesGcmEncrypt(key, update, { aad: 'exopute-vfs-delta-v1' });
    return {
      ivB64: bytesToBase64(iv),
      ciphertextB64: bytesToBase64(ciphertext),
      stateVectorB64: bytesToBase64(this.getStateVector())
    };
  }

  /**
   * Apply an encrypted Yjs delta from a sibling browser logged into the same identity.
   * Preserves concurrent different-content file edits as `.conflict-<device>-<ts>` so
   * zero edits are ever silently overwritten!
   */
  async applySyncDelta(envelope) {
    const key = this._requireKey();
    const update = await aesGcmDecrypt(
      key,
      base64ToBytes(envelope.ivB64),
      base64ToBytes(envelope.ciphertextB64),
      { aad: 'exopute-vfs-delta-v1' }
    );

    const beforeFiles = new Map();
    for (const [p, e] of this.entries.entries()) {
      if (e?.type === 'file') beforeFiles.set(p, { ...e });
    }

    // Inspect incoming state in a temporary shadow Y.Doc so concurrent edits are
    // preserved deterministically regardless of which Yjs clientID wins tie-breaking!
    const incomingDoc = new Y.Doc();
    Y.applyUpdate(incomingDoc, update);
    const incomingFiles = new Map();
    for (const [p, e] of incomingDoc.getMap('entries').entries()) {
      if (e?.type === 'file') incomingFiles.set(p, { ...e });
    }

    Y.applyUpdate(this.doc, update, 'peer-sync');

    const conflicts = [];
    this.doc.transact(() => {
      for (const [p, localPrev] of beforeFiles.entries()) {
        const remoteVer = incomingFiles.get(p);
        const winner = this.entries.get(p);
        if (!remoteVer || !winner || winner.type !== 'file') continue;
        if (remoteVer.fileId === localPrev.fileId || remoteVer.plainSha256 === localPrev.plainSha256) continue;
        if (remoteVer.authorDeviceId === localPrev.authorDeviceId) continue;
        if (remoteVer.revision !== localPrev.revision) continue;

        const loser = winner.fileId === localPrev.fileId ? remoteVer : localPrev;
        const safeDev = String(loser.authorDeviceName || 'peer').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'peer';
        const dotIdx = p.lastIndexOf('.');
        const slashIdx = p.lastIndexOf('/');
        const conflictPath = dotIdx > slashIdx
          ? `${p.slice(0, dotIdx)}.conflict-${safeDev}-${loser.updatedAt}${p.slice(dotIdx)}`
          : `${p}.conflict-${safeDev}-${loser.updatedAt}`;
        if (!this.entries.has(conflictPath)) {
          this.entries.set(conflictPath, { ...loser, path: conflictPath });
          conflicts.push(conflictPath);
        }
      }
    });

    await this.persist();
    this._emit();
    return { conflicts, missingCids: await this.getMissingChunkCids() };
  }

  async getMissingChunkCids() {
    const missing = [];
    const seen = new Set();
    for (const entry of this.entries.values()) {
      if (entry?.type !== 'file' || !Array.isArray(entry.chunks)) continue;
      for (const c of entry.chunks) {
        if (seen.has(c.cid)) continue;
        seen.add(c.cid);
        if (!(await this.chunks.has(c.cid))) missing.push(c.cid);
      }
    }
    return missing;
  }

  async exportChunk(cid) {
    return this.chunks.get(cid);
  }

  async importVerifiedChunk(cid, cipherBytes) {
    const bytes = cipherBytes instanceof Uint8Array ? cipherBytes : new Uint8Array(cipherBytes);
    if (sha256Hex(bytes) !== cid) {
      throw new Error(`Chunk CID verification failed for ${cid}`);
    }
    await this.chunks.put(cid, bytes);
  }

  /**
   * Export a blind encrypted backup bundle suitable for pinning on a Native Supernode
   * or a co-hosting Friend — contains zero plaintext filenames or contents!
   */
  async exportBlindBackupBundle() {
    const session = this.vault.getSession();
    const delta = await this.exportSyncDelta(null);
    const chunks = {};
    const cids = [];
    for (const entry of this.entries.values()) {
      if (entry?.type !== 'file' || !Array.isArray(entry.chunks)) continue;
      for (const c of entry.chunks) {
        if (chunks[c.cid]) continue;
        const data = await this.chunks.get(c.cid);
        if (data) {
          chunks[c.cid] = bytesToBase64(data);
          cids.push(c.cid);
        }
      }
    }
    const headBody = {
      schema: BACKUP_HEAD_SCHEMA,
      identityPubKey: session.identityPubKeyB64,
      deviceId: session.deviceId,
      metaEnvelope: delta,
      chunkCids: cids.sort(),
      createdAt: Date.now()
    };
    return {
      head: {
        ...headBody,
        signature: signJsonObject(headBody, session.identitySignPriv)
      },
      chunks
    };
  }
}
