/**
 * @fileoverview Browser Live Mesh Transport Bridge for eXoPute Desktop.
 *
 * Connects:
 *   - WireGuardMeshManager (compiled Rust WASM Noise_IKpsk2 frames)
 *   - EncryptedVfs (live multi-browser same-identity delta + CID chunk cloning)
 *   - IdentityVaultManager (6-digit SAS live device-to-device cloning)
 *   - FriendsAndHostingManager (friend presence, mutual bonds, CubeChat-style catalog + block fetch)
 *   - WebRTC Videochat & Screensharing (DTLS-SRTP fingerprint bound inside WireGuard tunnel)
 *
 * Uses BroadcastChannel (`exopute-local-mesh-v1`) immediately for zero-config multi-tab /
 * same-origin browser testing, and optionally bridges onto PeerCompute's NetworkManager
 * (libp2p WebRTC + WSS relay) when the user connects to a live relay!
 */

import {
  base64ToBytes,
  bytesToBase64,
  bytesToHex
} from '../../../peercompute/src/peercompute/exopute.js';

const CHANNEL_NAME = 'exopute-local-mesh-v1';

export class ExoputeTransportBridge {
  constructor({
    vault,
    vfs,
    wgMesh,
    friendsHosting,
    onLog = () => {},
    onRemoteMediaStream = () => {},
    onPairingEvent = () => {}
  }) {
    this.vault = vault;
    this.vfs = vfs;
    this.wgMesh = wgMesh;
    this.friendsHosting = friendsHosting;
    this.onLog = onLog;
    this.onRemoteMediaStream = onRemoteMediaStream;
    this.onPairingEvent = onPairingEvent;

    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
    this.pendingCatalog = new Map(); // reqId -> { resolve, reject }
    this.pendingBlock = new Map(); // reqId -> { resolve, reject }
    this.peerConnections = new Map(); // key -> RTCPeerConnection
    this.localStreams = new Map();
    this.networkManager = null;
    this.relayConnected = false;
    this.presenceTimer = null;

    if (this.channel) {
      this.channel.onmessage = (event) => {
        void this._handleEnvelope(event.data);
      };
    }

    this.wgMesh.onUnderlaySend = ({ networkId, fromWGPubHex, toWGPubHex, packet }) => {
      this._broadcast({
        kind: 'wg-packet',
        networkId,
        fromWGPubHex,
        toWGPubHex,
        packetB64: bytesToBase64(packet)
      });
    };
  }

  _broadcast(msg) {
    const senderDeviceId = this.vault.isUnlocked() ? this.vault.getPublicState().deviceId : 'anon';
    const envelope = { ...msg, _senderDeviceId: senderDeviceId, _ts: Date.now() };
    try {
      this.channel?.postMessage(envelope);
    } catch { /* channel closed */ }
    if (this.networkManager && this.relayConnected) {
      try {
        this.networkManager.broadcast?.({ exoputeEnvelope: envelope });
      } catch { /* ignore relay send error */ }
    }
  }

  startPresenceLoop() {
    this.stopPresenceLoop();
    const tick = () => {
      if (!this.vault.isUnlocked()) return;
      const state = this.vault.getPublicState();
      for (const net of this.wgMesh.listNetworks()) {
        try {
          const beacon = this.wgMesh.createSignedPresenceBeacon(net.networkId, {
            path: this.relayConnected ? 'direct-webrtc' : 'direct-webrtc',
            rttMs: 2
          });
          this._broadcast({ kind: 'wg-presence', networkId: net.networkId, beacon });
        } catch { /* ignore */ }
      }
      for (const friend of this.friendsHosting.listFriends()) {
        this._broadcast({
          kind: 'friend-presence',
          pairTopic: friend.pairTopic,
          fromIdentityPubKey: state.identityPubKey,
          username: state.username,
          activity: `hosting ${this.friendsHosting.getHostingSummary().owned.length} pkgs`,
          rttMs: 3
        });
      }
    };
    tick();
    this.presenceTimer = setInterval(tick, 4000);
  }

  stopPresenceLoop() {
    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
  }

  async connectRelay({ gameId = 'exopute-desktop', roomId = 'mesh-rendezvous' } = {}) {
    if (this.relayConnected) return true;
    try {
      const { NetworkManager } = await import('../../../peercompute/src/peercompute/networkManager/NetworkManager.js');
      let relayConfig = {};
      try {
        const resp = await fetch('./inference/relay-config.json');
        if (resp.ok) relayConfig = await resp.json();
      } catch { /* fallback to local defaults */ }
      this.networkManager = new NetworkManager({
        gameId,
        roomId,
        bootstrapPeers: relayConfig.bootstrapPeers || [],
        webrtc: relayConfig.webrtc || {},
        pubsubType: relayConfig.pubsubType || 'gossipsub'
      });
      this.networkManager.addMessageHandler?.((msg) => {
        if (msg?.exoputeEnvelope) {
          void this._handleEnvelope(msg.exoputeEnvelope);
        }
      });
      await this.networkManager.initialize();
      this.relayConnected = true;
      this.onLog('Connected to PeerCompute libp2p relay fabric.');
      return true;
    } catch (error) {
      this.onLog(`Relay connect unavailable (${error.message}); continuing on local BroadcastChannel mesh.`);
      return false;
    }
  }

  announceMemberClaim(memberClaim) {
    this._broadcast({ kind: 'wg-member-claim', memberClaim });
  }

  announceFriendBond(mutualBond) {
    this._broadcast({ kind: 'friend-bond', mutualBond });
  }

  sendPairingAccept(pairId, targetEphPubB64) {
    this._broadcast({ kind: 'pair-accept', pairId, targetEphPubB64 });
  }

  sendPairingSealed(sealedBundle) {
    this._broadcast({ kind: 'pair-sealed', sealedBundle });
  }

  async broadcastVfsSelfSync() {
    if (!this.vault.isUnlocked()) return;
    const s = this.vault.getSession();
    const delta = await this.vfs.exportSyncDelta(null);
    this._broadcast({
      kind: 'vfs-sync-delta',
      selfSyncTopic: s.selfSyncTopic,
      identityPubKey: s.identityPubKeyB64,
      delta
    });
    this.onLog('Broadcast encrypted VFS delta to same-identity sibling browsers.');
  }

  requestPeerCatalog(targetIdentityPubKey) {
    const s = this.vault.getSession();
    const reqId = crypto.randomUUID();
    const networkIds = this.wgMesh.listNetworks().map((n) => n.networkId);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingCatalog.delete(reqId);
        reject(new Error('Catalog query timed out (peer may be offline)'));
      }, 4000);
      this.pendingCatalog.set(reqId, {
        resolve: (val) => { clearTimeout(timer); resolve(val); },
        reject: (err) => { clearTimeout(timer); reject(err); }
      });
      this._broadcast({
        kind: 'catalog-query',
        reqId,
        targetIdentityPubKey,
        callerPubKey: s.identityPubKeyB64,
        callerNetworkIds: networkIds
      });
    });
  }

  requestPeerBlock(targetIdentityPubKey, cid) {
    const s = this.vault.getSession();
    const reqId = crypto.randomUUID();
    const networkIds = this.wgMesh.listNetworks().map((n) => n.networkId);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingBlock.delete(reqId);
        reject(new Error(`Block fetch timed out for ${cid.slice(0, 12)}…`));
      }, 5000);
      this.pendingBlock.set(reqId, {
        resolve: (val) => { clearTimeout(timer); resolve(val); },
        reject: (err) => { clearTimeout(timer); reject(err); }
      });
      this._broadcast({
        kind: 'block-query',
        reqId,
        targetIdentityPubKey,
        cid,
        callerPubKey: s.identityPubKeyB64,
        callerNetworkIds: networkIds
      });
    });
  }

  // --- WireGuard-Authenticated WebRTC Videochat & Screensharing ---

  async startAuthenticatedMediaCall({ networkId, targetOverlayIp, kind = 'video' }) {
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('RTCPeerConnection not available in this browser');
    }
    const stream = kind === 'screenshare'
      ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }
    const key = `${networkId}:${targetOverlayIp}:${kind}`;
    this.peerConnections.get(key)?.close();
    this.peerConnections.set(key, pc);
    this.localStreams.set(key, stream);

    pc.ontrack = (evt) => {
      this.onRemoteMediaStream({ networkId, targetOverlayIp, kind, stream: evt.streams[0] || new MediaStream([evt.track]) });
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this._waitIceGather(pc, 1500);
    const localSdp = pc.localDescription?.sdp || offer.sdp;
    const signal = this.wgMesh.createAuthenticatedMediaSignal({
      networkId,
      callKind: kind,
      sdpType: 'offer',
      sdp: localSdp
    });
    this.wgMesh.sendOverlayJson(networkId, targetOverlayIp, { type: 'wg-media-signal', signal });
    this.onLog(`Sent WG-authenticated ${kind} offer (DTLS ${signal.dtlsFingerprint.slice(0, 23)}…) to ${targetOverlayIp}.`);
    return { stream, dtlsFingerprint: signal.dtlsFingerprint };
  }

  async _handleMediaSignal(networkId, fromOverlayIp, signal) {
    const verified = this.wgMesh.verifyAuthenticatedMediaSignal(networkId, signal);
    const key = `${networkId}:${fromOverlayIp}:${verified.callKind}`;
    if (verified.sdpType === 'offer') {
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
      this.peerConnections.get(key)?.close();
      this.peerConnections.set(key, pc);
      pc.ontrack = (evt) => {
        this.onRemoteMediaStream({
          networkId,
          targetOverlayIp: fromOverlayIp,
          kind: verified.callKind,
          dtlsFingerprint: verified.dtlsFingerprint,
          stream: evt.streams[0] || new MediaStream([evt.track])
        });
      };
      await pc.setRemoteDescription({ type: 'offer', sdp: verified.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this._waitIceGather(pc, 1500);
      const ansSignal = this.wgMesh.createAuthenticatedMediaSignal({
        networkId,
        callKind: verified.callKind,
        sdpType: 'answer',
        sdp: pc.localDescription?.sdp || answer.sdp
      });
      this.wgMesh.sendOverlayJson(networkId, fromOverlayIp, { type: 'wg-media-signal', signal: ansSignal });
      this.onLog(`Verified incoming ${verified.callKind} DTLS fingerprint over WireGuard from ${fromOverlayIp}.`);
    } else if (verified.sdpType === 'answer') {
      const pc = this.peerConnections.get(key);
      if (pc) {
        await pc.setRemoteDescription({ type: 'answer', sdp: verified.sdp });
        this.onLog(`Verified ${verified.callKind} answer DTLS fingerprint (${verified.dtlsFingerprint.slice(0, 23)}…) from ${fromOverlayIp}.`);
      }
    }
  }

  _waitIceGather(pc, timeoutMs) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }

  async _handleEnvelope(msg) {
    if (!msg || typeof msg !== 'object') return;
    const selfDeviceId = this.vault.isUnlocked() ? this.vault.getPublicState().deviceId : 'anon';
    if (msg._senderDeviceId && msg._senderDeviceId === selfDeviceId) return;

    if (msg.kind === 'pair-accept' || msg.kind === 'pair-sealed') {
      this.onPairingEvent(msg);
      return;
    }

    if (!this.vault.isUnlocked()) return;
    const s = this.vault.getSession();
    const selfWGPubHex = bytesToHex(s.deviceWGPub);

    try {
      switch (msg.kind) {
        case 'wg-packet': {
          if (msg.toWGPubHex !== selfWGPubHex) return;
          const out = this.wgMesh.receiveUnderlayPacket(msg.networkId, msg.fromWGPubHex, base64ToBytes(msg.packetB64));
          if (out?.message?.type === 'wg-media-signal') {
            await this._handleMediaSignal(msg.networkId, out.overlayIp, out.message.signal);
          }
          break;
        }
        case 'wg-presence': {
          if (this.wgMesh.networks.has(msg.networkId)) {
            this.wgMesh.recordSignedPresence(msg.networkId, msg.beacon);
          }
          break;
        }
        case 'wg-member-claim': {
          const claim = msg.memberClaim;
          if (!claim || !this.wgMesh.networks.has(claim.networkId)) return;
          const net = this.wgMesh.networks.get(claim.networkId);
          if (net.genesis.founderPubKey !== s.identityPubKeyB64) return;
          const bundle = await this.wgMesh.admitMemberClaim(claim);
          this._broadcast({ kind: 'wg-roster-approval', targetDeviceId: claim.deviceId, bundle });
          this.onLog(`Admitted ${claim.username} (${claim.overlayIpv4}) via single-use GUID invite.`);
          break;
        }
        case 'wg-roster-approval': {
          if (msg.targetDeviceId !== s.deviceId) return;
          await this.wgMesh.applyApprovalBundle(msg.bundle);
          this.onLog(`Joined WireGuard network ${msg.bundle.networkSecrets.name} via founder approval.`);
          break;
        }
        case 'vfs-sync-delta': {
          if (msg.selfSyncTopic !== s.selfSyncTopic || msg.identityPubKey !== s.identityPubKeyB64) return;
          const res = await this.vfs.applySyncDelta(msg.delta);
          if (res.missingCids.length > 0) {
            this._broadcast({
              kind: 'vfs-chunk-request',
              selfSyncTopic: s.selfSyncTopic,
              cids: res.missingCids
            });
          }
          this.onLog(`Synced encrypted VFS delta (${res.missingCids.length} chunk(s) requested, ${res.conflicts.length} conflict(s)).`);
          break;
        }
        case 'vfs-chunk-request': {
          if (msg.selfSyncTopic !== s.selfSyncTopic) return;
          for (const cid of msg.cids || []) {
            const bytes = await this.vfs.exportChunk(cid);
            if (bytes) {
              this._broadcast({
                kind: 'vfs-chunk-response',
                selfSyncTopic: s.selfSyncTopic,
                cid,
                bytesB64: bytesToBase64(bytes)
              });
            }
          }
          break;
        }
        case 'vfs-chunk-response': {
          if (msg.selfSyncTopic !== s.selfSyncTopic) return;
          await this.vfs.importVerifiedChunk(msg.cid, base64ToBytes(msg.bytesB64));
          this.vfs._emit();
          break;
        }
        case 'friend-bond': {
          if (msg.mutualBond?.toIdentityPubKey !== s.identityPubKeyB64) return;
          const added = await this.friendsHosting.completeFriendBond(msg.mutualBond);
          this.onLog(`Friend bond completed with ${added.username}.`);
          break;
        }
        case 'friend-presence': {
          const friend = this.friendsHosting.friends.get(msg.fromIdentityPubKey);
          if (friend && friend.pairTopic === msg.pairTopic) {
            this.friendsHosting.updateFriendPresence(msg.fromIdentityPubKey, {
              online: true,
              path: 'direct-webrtc',
              activity: msg.activity,
              rttMs: msg.rttMs
            });
          }
          break;
        }
        case 'catalog-query': {
          if (msg.targetIdentityPubKey && msg.targetIdentityPubKey !== s.identityPubKeyB64) return;
          const entries = this.friendsHosting.getCatalogForCaller({
            callerPubKey: msg.callerPubKey,
            callerNetworkIds: msg.callerNetworkIds
          });
          this._broadcast({
            kind: 'catalog-response',
            reqId: msg.reqId,
            fromIdentityPubKey: s.identityPubKeyB64,
            entries
          });
          break;
        }
        case 'catalog-response': {
          const waiter = this.pendingCatalog.get(msg.reqId);
          if (waiter) {
            this.pendingCatalog.delete(msg.reqId);
            waiter.resolve(msg.entries || []);
          }
          break;
        }
        case 'block-query': {
          if (msg.targetIdentityPubKey && msg.targetIdentityPubKey !== s.identityPubKeyB64) return;
          try {
            const bytes = this.friendsHosting.getScopedBlockForCaller(msg.cid, {
              callerPubKey: msg.callerPubKey,
              callerNetworkIds: msg.callerNetworkIds
            });
            this._broadcast({
              kind: 'block-response',
              reqId: msg.reqId,
              cid: msg.cid,
              ok: true,
              bytesB64: bytesToBase64(bytes)
            });
          } catch (err) {
            this._broadcast({
              kind: 'block-response',
              reqId: msg.reqId,
              cid: msg.cid,
              ok: false,
              error: err.message
            });
          }
          break;
        }
        case 'block-response': {
          const waiter = this.pendingBlock.get(msg.reqId);
          if (waiter) {
            this.pendingBlock.delete(msg.reqId);
            if (msg.ok) waiter.resolve(base64ToBytes(msg.bytesB64));
            else waiter.reject(new Error(msg.error || 'Block unavailable'));
          }
          break;
        }
        default:
          break;
      }
    } catch (error) {
      this.onLog(`Transport error (${msg.kind}): ${error.message}`);
    }
  }

  dispose() {
    this.stopPresenceLoop();
    for (const pc of this.peerConnections.values()) pc.close();
    this.peerConnections.clear();
    for (const stream of this.localStreams.values()) {
      for (const t of stream.getTracks()) t.stop();
    }
    this.localStreams.clear();
    this.channel?.close();
    void this.networkManager?.destroy?.();
  }
}
