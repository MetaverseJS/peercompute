/**
 * @fileoverview Browser-Born WASM WireGuard Mesh Manager (plan/eXoPute/02-wasm-wireguard-desktop.md).
 *
 * - Creates browser-born WireGuard networks (signed NetworkGenesis + deterministic ULA IPv6
 *   + CGNAT 100.64.x.y + opaque HMAC rendezvous topic) persisted encrypted in localStorage.
 * - Mints single-use per-individual GUID invite links in URL fragments (`#wg-invite=v1.<token>`)
 *   with both pre-signed offline admission and live founder approval modes.
 * - Drives real Noise_IKpsk2 handshakes + Type 4 encrypted transport packets through our compiled
 *   Rust WASM WireGuard engine (`@exopute/wireguard-wasm`) over any pluggable underlay
 *   (WebRTC unordered DataChannels, PeerCompute NetworkManager, BroadcastChannel, or Supernode).
 * - Multiplexes E2EE Chat, chunked P2P File Drop, signed Presence, and WireGuard-authenticated
 *   WebRTC Video/Screenshare SDP DTLS-fingerprint signaling inside the encrypted tunnel!
 */

import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  hexToBytes,
  hkdfSha256,
  hmacSha256,
  randomBytes,
  sha256Hex,
  signJsonObject,
  utf8ToBytes,
  verifyJsonObject
} from './cryptoHelpers.js';

export const WG_NETWORKS_STORAGE_KEY = 'exopute.wg.networks.v1';
export const WG_GENESIS_SCHEMA = 'exopute.wg.genesis.v1';
export const WG_INVITE_SCHEMA = 'exopute.wg.invite.v1';
export const WG_PRESIGNED_SCHEMA = 'exopute.wg.presigned.v1';
export const WG_MEMBER_CERT_SCHEMA = 'exopute.wg.member.v1';
export const WG_ROSTER_SCHEMA = 'exopute.wg.roster.v1';
export const WG_PRESENCE_SCHEMA = 'exopute.wg.presence.v1';
export const WG_MEDIA_SIG_SCHEMA = 'exopute.wg.media-signal.v1';

export function deriveRendezvousTopic(rendezvousSeedBytes, epoch = 1) {
  return 'exopute.wg.v1.' + bytesToHex(hmacSha256(rendezvousSeedBytes, `rendezvous-epoch-${epoch}`)).slice(0, 24);
}

export function deriveOverlayIpv6(networkId, deviceWGPubHex) {
  const netHex = sha256Hex(`net:${networkId}`).slice(0, 12);
  const devHex = sha256Hex(`dev:${deviceWGPubHex}`).slice(0, 16);
  return `fd45:786f:${netHex.slice(0, 4)}:${netHex.slice(4, 8)}:${devHex.slice(0, 4)}:${devHex.slice(4, 8)}:${devHex.slice(8, 12)}:${devHex.slice(12, 16)}`;
}

export function extractSdpFingerprint(sdp) {
  const match = String(sdp || '').match(/a=fingerprint:sha-256\s+([0-9A-Fa-f:]+)/);
  return match ? match[1].toUpperCase() : '';
}

export class WireGuardMeshManager {
  constructor({
    vaultManager,
    wgEngine,
    storage = null,
    storageKey = WG_NETWORKS_STORAGE_KEY,
    onUnderlaySend = null,
    onOverlayMessage = null
  } = {}) {
    if (!vaultManager) throw new Error('WireGuardMeshManager requires vaultManager');
    if (!wgEngine) throw new Error('WireGuardMeshManager requires loaded Rust WASM wgEngine');
    this.vault = vaultManager;
    this.wgEngine = wgEngine;
    this.storage = storage || vaultManager.storage;
    this.storageKey = storageKey;
    this.onUnderlaySend = onUnderlaySend;
    this.onOverlayMessage = onOverlayMessage;

    this.networks = new Map(); // networkId -> internal network state
    this.interfaces = new Map(); // networkId -> WASM WireGuardInterface
    this.presence = new Map(); // networkId -> Map<deviceId, presenceInfo>
    this.chatLog = new Map(); // networkId -> Array<chatMsg>
    this.receivedFiles = new Map(); // networkId -> Array<fileDrop>
    this.pendingInvites = new Map(); // networkId -> Array<admissionReq>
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

  async loadPersistedNetworks() {
    const s = this.vault.getSession();
    const raw = this.storage.getItem(this.storageKey);
    if (!raw) return [];
    const env = JSON.parse(raw);
    const plain = await aesGcmDecrypt(s.vaultMasterKey, base64ToBytes(env.iv), base64ToBytes(env.ciphertext), {
      aad: this.storageKey
    });
    const list = JSON.parse(bytesToUtf8(plain));
    this.networks.clear();
    for (const net of list) {
      this.networks.set(net.networkId, net);
      this._ensureInterface(net.networkId);
    }
    this._emit({ kind: 'loaded' });
    return this.listNetworks();
  }

  async persistNetworks() {
    const s = this.vault.getSession();
    const serialized = utf8ToBytes(JSON.stringify([...this.networks.values()]));
    const { iv, ciphertext } = await aesGcmEncrypt(s.vaultMasterKey, serialized, { aad: this.storageKey });
    this.storage.setItem(this.storageKey, JSON.stringify({
      schema: 'exopute.wg.networks.v1',
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(ciphertext),
      updatedAt: Date.now()
    }));
  }

  _ensureInterface(networkId) {
    const net = this.networks.get(networkId);
    if (!net) throw new Error(`Unknown WireGuard network: ${networkId}`);
    const s = this.vault.getSession();
    const selfPubHex = bytesToHex(s.deviceWGPub);

    let iface = this.interfaces.get(networkId);
    const selfMember = net.members.find((m) => m.deviceWGPubKeyHex === selfPubHex) || net.members[0];
    if (!iface) {
      iface = this.wgEngine.createInterface({
        localPrivateKey: s.deviceWGPriv,
        overlayIpv4: selfMember?.overlayIpv4 || '100.64.0.1',
        overlayIpv6: selfMember?.overlayIpv6 || deriveOverlayIpv6(networkId, selfPubHex)
      });
      this.interfaces.set(networkId, iface);
    }

    const activePubs = new Set();
    const psk = hkdfSha256(hexToBytes(net.networkEpochKeyHex), `wg-psk-${net.epoch}`, 32);
    for (const member of net.members) {
      if (member.deviceWGPubKeyHex === selfPubHex) continue;
      if (net.revokedIdentityPubKeys.includes(member.identityPubKey)) continue;
      activePubs.add(member.deviceWGPubKeyHex);
      const existing = iface.getSanitizedStatus().peers.find((p) => p.publicKeyHex === member.deviceWGPubKeyHex);
      if (!existing) {
        iface.addPeer({
          publicKey: hexToBytes(member.deviceWGPubKeyHex),
          presharedKey: psk,
          allowedIps: [member.overlayIpv4, member.overlayIpv6].filter(Boolean),
          endpointId: member.deviceId,
          label: member.label || member.username
        });
      }
    }
    // Evict any removed/revoked peers immediately
    for (const p of iface.getSanitizedStatus().peers) {
      if (!activePubs.has(p.publicKeyHex)) {
        iface.removePeer(p.publicKeyHex);
      }
    }
    return iface;
  }

  async createNetwork({ name, cidrPrefix = '100.64' } = {}) {
    const s = this.vault.getSession();
    const cleanName = String(name || 'exopute-mesh').trim().slice(0, 64);
    const networkId = 'net_' + bytesToHex(randomBytes(8));
    const rendezvousSeedHex = bytesToHex(randomBytes(32));
    const networkEpochKeyHex = bytesToHex(randomBytes(32));
    const selfWGPubHex = bytesToHex(s.deviceWGPub);
    const createdAt = Date.now();

    const genesisBody = {
      schema: WG_GENESIS_SCHEMA,
      networkId,
      name: cleanName,
      cidr: `${cidrPrefix}.0.0/16`,
      founderPubKey: s.identityPubKeyB64,
      createdAt
    };
    const genesis = {
      ...genesisBody,
      signature: signJsonObject(genesisBody, s.identitySignPriv)
    };

    const founderMember = {
      identityPubKey: s.identityPubKeyB64,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      username: s.profile.username,
      label: s.profile.username,
      role: 'founder',
      deviceWGPubKeyHex: selfWGPubHex,
      overlayIpv4: `${cidrPrefix}.0.1`,
      overlayIpv6: deriveOverlayIpv6(networkId, selfWGPubHex),
      joinedAt: createdAt
    };

    const net = {
      networkId,
      name: cleanName,
      cidrPrefix,
      epoch: 1,
      genesis,
      rendezvousSeedHex,
      networkEpochKeyHex,
      rendezvousTopic: deriveRendezvousTopic(hexToBytes(rendezvousSeedHex), 1),
      nextHostOctet: 2,
      members: [founderMember],
      invites: [],
      consumedInviteGuids: [],
      revokedIdentityPubKeys: []
    };

    this.networks.set(networkId, net);
    this._ensureInterface(networkId);
    await this.persistNetworks();
    this._emit({ kind: 'network-created', networkId });
    return this.getNetworkSummary(networkId);
  }

  /**
   * Mint a single-use per-individual GUID invite link carried strictly inside the URL fragment
   * (`#wg-invite=v1.<base64url>`) so HTTP servers and proxies never see the invite secret.
   */
  async mintInviteLink({
    networkId,
    label = 'Guest',
    role = 'member',
    expiresInMs = 24 * 60 * 60 * 1000,
    mode = 'presigned',
    originUrl = 'https://exopute.net/'
  } = {}) {
    const net = this.networks.get(networkId);
    if (!net) throw new Error(`Unknown network: ${networkId}`);
    const s = this.vault.getSession();
    if (net.genesis.founderPubKey !== s.identityPubKeyB64) {
      throw new Error('Only the network founder can mint GUID invites');
    }

    const inviteGuid = crypto.randomUUID();
    const oneTimeSecretBytes = randomBytes(24);
    const oneTimeSecretB64 = bytesToBase64Url(oneTimeSecretBytes);
    const assignedIpv4 = `${net.cidrPrefix}.0.${net.nextHostOctet}`;
    net.nextHostOctet += 1;
    const now = Date.now();
    const expiresAt = now + expiresInMs;

    const inviteBody = {
      schema: WG_INVITE_SCHEMA,
      networkId: net.networkId,
      networkName: net.name,
      cidrPrefix: net.cidrPrefix,
      epoch: net.epoch,
      inviteGuid,
      label: String(label || 'Guest').trim().slice(0, 48),
      role: role === 'co-admin' ? 'co-admin' : 'member',
      maxUses: 1,
      admissionMode: mode === 'live-approval' ? 'live-approval' : 'presigned',
      assignedIpv4,
      founderPubKey: s.identityPubKeyB64,
      founderDeviceWGPubKeyHex: bytesToHex(s.deviceWGPub),
      founderOverlayIpv4: net.members[0]?.overlayIpv4 || `${net.cidrPrefix}.0.1`,
      founderUsername: s.profile.username,
      secretHash: sha256Hex(oneTimeSecretBytes),
      issuedAt: now,
      expiresAt
    };
    const signedInvite = {
      ...inviteBody,
      signature: signJsonObject(inviteBody, s.identitySignPriv)
    };

    let sealedGrant = null;
    if (inviteBody.admissionMode === 'presigned') {
      const grantKey = hkdfSha256(oneTimeSecretBytes, `exopute/wg-invite/${inviteGuid}`, 32);
      const grantBody = {
        schema: WG_PRESIGNED_SCHEMA,
        networkId: net.networkId,
        inviteGuid,
        epoch: net.epoch,
        rendezvousSeedHex: net.rendezvousSeedHex,
        networkEpochKeyHex: net.networkEpochKeyHex,
        members: net.members,
        genesis: net.genesis,
        assignedIpv4,
        expiresAt
      };
      const signedGrant = {
        ...grantBody,
        signature: signJsonObject(grantBody, s.identitySignPriv)
      };
      const enc = await aesGcmEncrypt(grantKey, utf8ToBytes(JSON.stringify(signedGrant)), { aad: inviteGuid });
      sealedGrant = {
        iv: bytesToBase64Url(enc.iv),
        ct: bytesToBase64Url(enc.ciphertext)
      };
    }

    const fragmentPayload = {
      invite: signedInvite,
      secret: oneTimeSecretB64,
      ...(sealedGrant ? { grant: sealedGrant } : {})
    };
    const token = bytesToBase64Url(utf8ToBytes(JSON.stringify(fragmentPayload)));
    const fragment = `#wg-invite=v1.${token}`;
    const link = `${originUrl.replace(/#.*$/, '')}${fragment}`;

    net.invites.push({
      inviteGuid,
      label: inviteBody.label,
      role: inviteBody.role,
      assignedIpv4,
      admissionMode: inviteBody.admissionMode,
      secretHash: inviteBody.secretHash,
      issuedAt: now,
      expiresAt,
      consumed: false,
      revoked: false
    });
    await this.persistNetworks();
    this._emit({ kind: 'invite-minted', networkId, inviteGuid });

    return {
      inviteGuid,
      label: inviteBody.label,
      assignedIpv4,
      expiresAt,
      fragment,
      link
    };
  }

  static parseInviteFragment(linkOrFragment) {
    const raw = String(linkOrFragment || '');
    const idx = raw.indexOf('#wg-invite=v1.');
    const token = idx >= 0 ? raw.slice(idx + '#wg-invite=v1.'.length) : raw.replace(/^wg-invite=v1\./, '');
    const payload = JSON.parse(bytesToUtf8(base64UrlToBytes(token)));
    const invite = payload?.invite;
    if (!invite || invite.schema !== WG_INVITE_SCHEMA) {
      throw new Error('Invalid WireGuard invite payload');
    }
    const { signature, ...body } = invite;
    if (!verifyJsonObject(body, signature, invite.founderPubKey)) {
      throw new Error('WireGuard invite founder signature failed verification');
    }
    const secretBytes = base64UrlToBytes(payload.secret);
    if (sha256Hex(secretBytes) !== invite.secretHash) {
      throw new Error('WireGuard invite one-time secret mismatch');
    }
    if (Date.now() > invite.expiresAt) {
      throw new Error('WireGuard invite link has expired');
    }
    return { invite, secretBytes, grant: payload.grant || null };
  }

  /**
   * Invitee redeems a `#wg-invite=v1.` fragment link.
   * - In `presigned` mode: joins immediately (works even if Founder's browser is offline!) and
   *   produces a countersigned `memberCert` to announce to the Founder and online peers.
   * - In `live-approval` mode: returns a signed `admissionRequest` to send to the online Founder.
   */
  async redeemInviteLink(linkOrFragment) {
    const s = this.vault.getSession();
    const { invite, secretBytes, grant } = WireGuardMeshManager.parseInviteFragment(linkOrFragment);
    const selfWGPubHex = bytesToHex(s.deviceWGPub);
    const pop = bytesToHex(hmacSha256(secretBytes, `${invite.inviteGuid}|${s.identityPubKeyB64}|${selfWGPubHex}`));

    const claimBody = {
      schema: WG_MEMBER_CERT_SCHEMA,
      networkId: invite.networkId,
      inviteGuid: invite.inviteGuid,
      identityPubKey: s.identityPubKeyB64,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      username: s.profile.username,
      label: invite.label,
      role: invite.role,
      deviceWGPubKeyHex: selfWGPubHex,
      overlayIpv4: invite.assignedIpv4,
      overlayIpv6: deriveOverlayIpv6(invite.networkId, selfWGPubHex),
      pop,
      claimedAt: Date.now()
    };
    const memberClaim = {
      ...claimBody,
      signature: signJsonObject(claimBody, s.identitySignPriv)
    };

    if (invite.admissionMode === 'live-approval' || !grant) {
      return {
        mode: 'live-approval',
        invite,
        admissionRequest: memberClaim
      };
    }

    const grantKey = hkdfSha256(secretBytes, `exopute/wg-invite/${invite.inviteGuid}`, 32);
    const plain = await aesGcmDecrypt(grantKey, base64UrlToBytes(grant.iv), base64UrlToBytes(grant.ct), {
      aad: invite.inviteGuid
    });
    const signedGrant = JSON.parse(bytesToUtf8(plain));
    const { signature: gSig, ...gBody } = signedGrant;
    if (!verifyJsonObject(gBody, gSig, invite.founderPubKey)) {
      throw new Error('Pre-signed WireGuard grant failed founder verification');
    }

    const members = [...signedGrant.members];
    if (!members.some((m) => m.deviceWGPubKeyHex === selfWGPubHex)) {
      members.push({
        identityPubKey: s.identityPubKeyB64,
        deviceId: s.deviceId,
        deviceName: s.deviceName,
        username: s.profile.username,
        label: invite.label,
        role: invite.role,
        deviceWGPubKeyHex: selfWGPubHex,
        overlayIpv4: invite.assignedIpv4,
        overlayIpv6: deriveOverlayIpv6(invite.networkId, selfWGPubHex),
        inviteGuid: invite.inviteGuid,
        joinedAt: Date.now()
      });
    }

    const net = {
      networkId: invite.networkId,
      name: invite.networkName,
      cidrPrefix: invite.cidrPrefix,
      epoch: signedGrant.epoch,
      genesis: signedGrant.genesis,
      rendezvousSeedHex: signedGrant.rendezvousSeedHex,
      networkEpochKeyHex: signedGrant.networkEpochKeyHex,
      rendezvousTopic: deriveRendezvousTopic(hexToBytes(signedGrant.rendezvousSeedHex), signedGrant.epoch),
      nextHostOctet: members.length + 2,
      members,
      invites: [],
      consumedInviteGuids: [invite.inviteGuid],
      revokedIdentityPubKeys: []
    };

    this.networks.set(net.networkId, net);
    this._ensureInterface(net.networkId);
    await this.persistNetworks();
    this._emit({ kind: 'network-joined', networkId: net.networkId });

    return {
      mode: 'presigned',
      network: this.getNetworkSummary(net.networkId),
      memberClaim
    };
  }

  /**
   * Founder admits a peer's `memberClaim` (either from live-approval OR countersigned offline
   * presigned join), enforcing single-use `inviteGuid` anti-replay and updating the WASM WG table!
   */
  async admitMemberClaim(memberClaim) {
    if (!memberClaim || memberClaim.schema !== WG_MEMBER_CERT_SCHEMA) {
      throw new Error('Invalid member claim');
    }
    const net = this.networks.get(memberClaim.networkId);
    if (!net) throw new Error(`Unknown network: ${memberClaim.networkId}`);
    const { signature, ...body } = memberClaim;
    if (!verifyJsonObject(body, signature, memberClaim.identityPubKey)) {
      throw new Error('Member claim Ed25519 signature invalid');
    }
    if (net.revokedIdentityPubKeys.includes(memberClaim.identityPubKey)) {
      throw new Error('Identity is revoked from this WireGuard network');
    }
    if (net.consumedInviteGuids.includes(memberClaim.inviteGuid)) {
      throw new Error(`Invite GUID ${memberClaim.inviteGuid} has already been consumed (single-use)`);
    }
    const invite = net.invites.find((i) => i.inviteGuid === memberClaim.inviteGuid);
    if (!invite) throw new Error(`Unknown invite GUID ${memberClaim.inviteGuid}`);
    if (invite.revoked) throw new Error('Invite has been revoked');
    if (Date.now() > invite.expiresAt) throw new Error('Invite has expired');

    invite.consumed = true;
    net.consumedInviteGuids.push(memberClaim.inviteGuid);
    net.members.push({
      identityPubKey: memberClaim.identityPubKey,
      deviceId: memberClaim.deviceId,
      deviceName: memberClaim.deviceName,
      username: memberClaim.username,
      label: invite.label,
      role: invite.role,
      deviceWGPubKeyHex: memberClaim.deviceWGPubKeyHex,
      overlayIpv4: invite.assignedIpv4,
      overlayIpv6: deriveOverlayIpv6(net.networkId, memberClaim.deviceWGPubKeyHex),
      inviteGuid: memberClaim.inviteGuid,
      joinedAt: Date.now()
    });

    this._ensureInterface(net.networkId);
    await this.persistNetworks();
    this._emit({ kind: 'member-admitted', networkId: net.networkId, overlayIpv4: invite.assignedIpv4 });

    const s = this.vault.getSession();
    const rosterBody = {
      schema: WG_ROSTER_SCHEMA,
      networkId: net.networkId,
      epoch: net.epoch,
      members: net.members,
      revokedIdentityPubKeys: net.revokedIdentityPubKeys,
      updatedAt: Date.now()
    };
    return {
      roster: { ...rosterBody, signature: signJsonObject(rosterBody, s.identitySignPriv) },
      networkSecrets: {
        networkId: net.networkId,
        name: net.name,
        cidrPrefix: net.cidrPrefix,
        epoch: net.epoch,
        genesis: net.genesis,
        rendezvousSeedHex: net.rendezvousSeedHex,
        networkEpochKeyHex: net.networkEpochKeyHex
      }
    };
  }

  /**
   * Invitee completes live-approval join after Founder approves and delivers signed roster + secrets.
   */
  async applyApprovalBundle({ roster, networkSecrets }) {
    const { signature, ...rBody } = roster;
    if (!verifyJsonObject(rBody, signature, networkSecrets.genesis.founderPubKey)) {
      throw new Error('Roster signature verification failed');
    }
    const net = {
      ...networkSecrets,
      rendezvousTopic: deriveRendezvousTopic(hexToBytes(networkSecrets.rendezvousSeedHex), networkSecrets.epoch),
      nextHostOctet: roster.members.length + 2,
      members: roster.members,
      invites: [],
      consumedInviteGuids: [],
      revokedIdentityPubKeys: roster.revokedIdentityPubKeys || []
    };
    this.networks.set(net.networkId, net);
    this._ensureInterface(net.networkId);
    await this.persistNetworks();
    this._emit({ kind: 'network-joined', networkId: net.networkId });
    return this.getNetworkSummary(net.networkId);
  }

  /**
   * Revoke a member: bumps epoch, rotates rendezvousSeed + networkEpochKey (so revoked peer
   * can no longer find the rendezvous topic), and immediately evicts peer from WASM WireGuard!
   */
  async revokeMember(networkId, memberIdentityPubKey) {
    const net = this.networks.get(networkId);
    if (!net) throw new Error(`Unknown network: ${networkId}`);
    const s = this.vault.getSession();
    if (net.genesis.founderPubKey !== s.identityPubKeyB64) {
      throw new Error('Only the network founder can revoke members');
    }
    if (!net.revokedIdentityPubKeys.includes(memberIdentityPubKey)) {
      net.revokedIdentityPubKeys.push(memberIdentityPubKey);
    }
    net.members = net.members.filter((m) => m.identityPubKey !== memberIdentityPubKey);
    net.epoch += 1;
    net.rendezvousSeedHex = bytesToHex(randomBytes(32));
    net.networkEpochKeyHex = bytesToHex(randomBytes(32));
    net.rendezvousTopic = deriveRendezvousTopic(hexToBytes(net.rendezvousSeedHex), net.epoch);

    // Destroy and rebuild WASM interface with rotated epoch PSK and revoked peer removed!
    this.interfaces.get(networkId)?.destroy();
    this.interfaces.delete(networkId);
    this._ensureInterface(networkId);
    await this.persistNetworks();
    this._emit({ kind: 'member-revoked', networkId, memberIdentityPubKey, epoch: net.epoch });
    return this.getNetworkSummary(networkId);
  }

  // --- Real WASM WireGuard Handshake & Encrypted Overlay Apps ---

  initiatePeerHandshake(networkId, peerWGPubHex) {
    const iface = this._ensureInterface(networkId);
    const out = iface.initiateHandshake(peerWGPubHex);
    this.onUnderlaySend?.({
      networkId,
      fromWGPubHex: iface.localPublicKeyHex,
      toWGPubHex: peerWGPubHex,
      packet: out.packet
    });
    return out;
  }

  receiveUnderlayPacket(networkId, fromWGPubHex, packetBytes) {
    const iface = this._ensureInterface(networkId);
    const outcome = iface.receiveUnderlayPacket(fromWGPubHex, packetBytes);

    if (outcome.kind === 'handshake-response') {
      this.onUnderlaySend?.({
        networkId,
        fromWGPubHex: iface.localPublicKeyHex,
        toWGPubHex: fromWGPubHex,
        packet: outcome.packet
      });
      this._emit({ kind: 'handshake-established', networkId, peerWGPubHex: fromWGPubHex });
      return outcome;
    }

    if (outcome.kind === 'handshake-established') {
      this._emit({ kind: 'handshake-established', networkId, peerWGPubHex: fromWGPubHex });
      return outcome;
    }

    if (outcome.kind === 'transport-data') {
      let decoded = null;
      try {
        decoded = JSON.parse(bytesToUtf8(outcome.plaintext));
      } catch {
        decoded = { type: 'raw', bytes: outcome.plaintext };
      }
      this._handleOverlayAppMessage(networkId, fromWGPubHex, decoded);
      this.onOverlayMessage?.({ networkId, fromWGPubHex, overlayIp: outcome.overlayIp, message: decoded });
      return { ...outcome, message: decoded };
    }
    return outcome;
  }

  _handleOverlayAppMessage(networkId, fromWGPubHex, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'chat') {
      const list = this.chatLog.get(networkId) || [];
      list.push({ ...msg, fromWGPubHex, receivedAt: Date.now() });
      this.chatLog.set(networkId, list.slice(-200));
      this._emit({ kind: 'chat', networkId, message: msg });
    } else if (msg.type === 'file-drop') {
      const raw = base64ToBytes(msg.dataB64);
      if (sha256Hex(raw) !== msg.sha256) {
        throw new Error('File drop SHA-256 verification failed');
      }
      const list = this.receivedFiles.get(networkId) || [];
      list.push({
        fileName: msg.fileName,
        mimeType: msg.mimeType,
        size: raw.length,
        sha256: msg.sha256,
        bytes: raw,
        fromUsername: msg.fromUsername,
        fromWGPubHex,
        receivedAt: Date.now()
      });
      this.receivedFiles.set(networkId, list.slice(-50));
      this._emit({ kind: 'file-drop', networkId, fileName: msg.fileName });
    } else if (msg.type === 'presence') {
      this.recordSignedPresence(networkId, msg.beacon);
    }
  }

  sendOverlayJson(networkId, dstOverlayIp, obj) {
    const iface = this._ensureInterface(networkId);
    const out = iface.sendToOverlayIp(dstOverlayIp, utf8ToBytes(JSON.stringify(obj)));
    this.onUnderlaySend?.({
      networkId,
      fromWGPubHex: iface.localPublicKeyHex,
      toWGPubHex: out.peerPublicKeyHex,
      packet: out.packet
    });
    return out;
  }

  sendChatMessage(networkId, dstOverlayIp, text) {
    const s = this.vault.getSession();
    const payload = {
      type: 'chat',
      id: crypto.randomUUID(),
      fromIdentityPubKey: s.identityPubKeyB64,
      fromUsername: s.profile.username,
      text: String(text || '').slice(0, 4000),
      sentAt: Date.now()
    };
    const out = this.sendOverlayJson(networkId, dstOverlayIp, payload);
    const list = this.chatLog.get(networkId) || [];
    list.push({ ...payload, local: true });
    this.chatLog.set(networkId, list.slice(-200));
    this._emit({ kind: 'chat', networkId, message: payload });
    return { ...out, message: payload };
  }

  sendFileDrop(networkId, dstOverlayIp, { fileName, bytes, mimeType = 'application/octet-stream' }) {
    const s = this.vault.getSession();
    const data = bytes instanceof Uint8Array ? bytes : utf8ToBytes(String(bytes || ''));
    const payload = {
      type: 'file-drop',
      fileName: String(fileName || 'file.bin').slice(0, 128),
      mimeType,
      size: data.length,
      sha256: sha256Hex(data),
      dataB64: bytesToBase64(data),
      fromUsername: s.profile.username,
      sentAt: Date.now()
    };
    return this.sendOverlayJson(networkId, dstOverlayIp, payload);
  }

  // --- Signed Presence & WireGuard-Authenticated WebRTC Media Signaling ---

  createSignedPresenceBeacon(networkId, { path = 'direct-webrtc', rttMs = 0, services = ['chat', 'files', 'video', 'screenshare'] } = {}) {
    const net = this.networks.get(networkId);
    if (!net) throw new Error(`Unknown network: ${networkId}`);
    const s = this.vault.getSession();
    const selfWGPubHex = bytesToHex(s.deviceWGPub);
    const member = net.members.find((m) => m.deviceWGPubKeyHex === selfWGPubHex);
    const body = {
      schema: WG_PRESENCE_SCHEMA,
      networkId,
      epoch: net.epoch,
      identityPubKey: s.identityPubKeyB64,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      username: s.profile.username,
      deviceWGPubKeyHex: selfWGPubHex,
      overlayIpv4: member?.overlayIpv4 || '',
      path,
      rttMs,
      services,
      timestamp: Date.now()
    };
    return {
      ...body,
      signature: signJsonObject(body, s.identitySignPriv)
    };
  }

  recordSignedPresence(networkId, beacon, { nowMs = Date.now() } = {}) {
    if (!beacon || beacon.schema !== WG_PRESENCE_SCHEMA || beacon.networkId !== networkId) return false;
    if (Math.abs(nowMs - beacon.timestamp) > 120_000) return false;
    const { signature, ...body } = beacon;
    if (!verifyJsonObject(body, signature, beacon.identityPubKey)) return false;
    const net = this.networks.get(networkId);
    if (!net || net.revokedIdentityPubKeys.includes(beacon.identityPubKey)) return false;
    let map = this.presence.get(networkId);
    if (!map) {
      map = new Map();
      this.presence.set(networkId, map);
    }
    map.set(beacon.deviceId, { ...beacon, lastSeenAt: nowMs });
    this._emit({ kind: 'presence', networkId, deviceId: beacon.deviceId });
    return true;
  }

  /**
   * Bind a WebRTC video/screenshare SDP offer/answer's DTLS-SRTP fingerprint to the user's
   * Ed25519 IdentitySignKey and transmit it exclusively inside the WASM WireGuard tunnel!
   */
  createAuthenticatedMediaSignal({ networkId, callKind = 'video', sdpType = 'offer', sdp }) {
    const s = this.vault.getSession();
    const dtlsFingerprint = extractSdpFingerprint(sdp);
    if (!dtlsFingerprint) {
      throw new Error('SDP missing required DTLS sha-256 fingerprint for WireGuard media binding');
    }
    const body = {
      schema: WG_MEDIA_SIG_SCHEMA,
      networkId,
      callKind: callKind === 'screenshare' ? 'screenshare' : 'video',
      sdpType,
      sdp,
      dtlsFingerprint,
      fromIdentityPubKey: s.identityPubKeyB64,
      fromDeviceWGPubKeyHex: bytesToHex(s.deviceWGPub),
      issuedAt: Date.now()
    };
    return {
      ...body,
      signature: signJsonObject(body, s.identitySignPriv)
    };
  }

  verifyAuthenticatedMediaSignal(networkId, signal) {
    if (!signal || signal.schema !== WG_MEDIA_SIG_SCHEMA || signal.networkId !== networkId) {
      throw new Error('Invalid WireGuard media signal');
    }
    const { signature, ...body } = signal;
    if (!verifyJsonObject(body, signature, signal.fromIdentityPubKey)) {
      throw new Error('Media signal Ed25519 signature invalid');
    }
    const actualFp = extractSdpFingerprint(signal.sdp);
    if (!actualFp || actualFp !== signal.dtlsFingerprint) {
      throw new Error('SDP DTLS fingerprint mismatch (possible MITM)');
    }
    const net = this.networks.get(networkId);
    if (!net || net.revokedIdentityPubKeys.includes(signal.fromIdentityPubKey)) {
      throw new Error('Media signal sender is not an authorized active network member');
    }
    return { verified: true, dtlsFingerprint: actualFp, callKind: signal.callKind, sdpType: signal.sdpType, sdp: signal.sdp };
  }

  getNetworkSummary(networkId) {
    const net = this.networks.get(networkId);
    if (!net) return null;
    const iface = this.interfaces.get(networkId);
    const wgStatus = iface?.getSanitizedStatus?.() || { peers: [] };
    const presMap = this.presence.get(networkId) || new Map();
    const selfPubHex = this.vault.isUnlocked() ? bytesToHex(this.vault.getSession().deviceWGPub) : '';
    const now = Date.now();

    return {
      networkId: net.networkId,
      name: net.name,
      cidr: `${net.cidrPrefix}.0.0/16`,
      epoch: net.epoch,
      rendezvousTopic: net.rendezvousTopic,
      founderPubKey: net.genesis.founderPubKey,
      isFounder: this.vault.isUnlocked() && net.genesis.founderPubKey === this.vault.getSession().identityPubKeyB64,
      members: net.members.map((m) => {
        const wgPeer = wgStatus.peers.find((p) => p.publicKeyHex === m.deviceWGPubKeyHex);
        const pres = presMap.get(m.deviceId);
        const online = m.deviceWGPubKeyHex === selfPubHex
          || Boolean(wgPeer?.established)
          || Boolean(pres && now - pres.lastSeenAt < 60_000);
        return {
          identityPubKey: m.identityPubKey,
          deviceId: m.deviceId,
          deviceName: m.deviceName,
          username: pres?.username || m.username,
          label: m.label,
          role: m.role,
          overlayIpv4: m.overlayIpv4,
          overlayIpv6: m.overlayIpv6,
          deviceWGPubKeyHex: m.deviceWGPubKeyHex,
          isSelf: m.deviceWGPubKeyHex === selfPubHex,
          online,
          established: Boolean(wgPeer?.established),
          path: m.deviceWGPubKeyHex === selfPubHex ? 'local' : (pres?.path || (wgPeer?.established ? 'direct-webrtc' : 'offline')),
          rttMs: pres?.rttMs ?? 0,
          txBytes: wgPeer?.txBytes ?? 0,
          rxBytes: wgPeer?.rxBytes ?? 0
        };
      }),
      activeInvites: net.invites.filter((i) => !i.consumed && !i.revoked && i.expiresAt > now).map((i) => ({
        inviteGuid: i.inviteGuid,
        label: i.label,
        assignedIpv4: i.assignedIpv4,
        expiresAt: i.expiresAt
      }))
    };
  }

  listNetworks() {
    return [...this.networks.keys()].map((id) => this.getNetworkSummary(id)).filter(Boolean);
  }

  destroy() {
    for (const iface of this.interfaces.values()) {
      iface.destroy();
    }
    this.interfaces.clear();
  }
}
