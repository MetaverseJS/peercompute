/**
 * @fileoverview WebTransport (HTTP/3 QUIC Unreliable Datagrams) <-> WASM WireGuard
 * Bridge for Browser-to-Supernode Static Spine links, with automatic fail-closed fallback
 * to unordered `RTCDataChannel` (`ordered: false, maxRetransmits: 0`).
 *
 * Eliminates browser mDNS obfuscation, SDP/ICE signaling overhead, and SCTP/TCP
 * head-of-line blocking when connecting browser WebGPU peers to native LAN/edge
 * `exopute-supernode` instances.
 */

export const WG_CARRIER_MODE = Object.freeze({
  WEBTRANSPORT_DGRAM: 'webtransport-dgram',
  WEBRTC_UNORDERED: 'webrtc-unordered'
});

/**
 * Wraps a browser `WebTransport` instance (or compatible mock) OR an unordered
 * `RTCDataChannel` into a uniform zero-HoL datagram carrier for `@exopute/wireguard-wasm`.
 */
export class WebTransportWireGuardBridge {
  constructor({
    wgInterface,
    remotePublicKeyHex,
    remoteOverlayIp,
    webTransportUrl = null,
    webTransportOptions = {},
    fallbackDataChannel = null,
    WebTransportCtor = (typeof globalThis !== 'undefined' ? globalThis.WebTransport : null)
  } = {}) {
    if (!wgInterface || !remotePublicKeyHex || !remoteOverlayIp) {
      throw new Error('wgInterface, remotePublicKeyHex, and remoteOverlayIp are required');
    }
    this.wg = wgInterface;
    this.remotePublicKeyHex = remotePublicKeyHex;
    this.remoteOverlayIp = remoteOverlayIp;
    this.webTransportUrl = webTransportUrl;
    this.webTransportOptions = webTransportOptions;
    this.fallbackDataChannel = fallbackDataChannel;
    this.WebTransportCtor = WebTransportCtor;

    this.mode = null;
    this.transport = null;
    this.writer = null;
    this.reader = null;
    this.closed = false;
    this.txPackets = 0;
    this.rxPackets = 0;
    this.droppedPackets = 0;
    this.onPlaintext = null;
  }

  async connect() {
    if (this.webTransportUrl && typeof this.WebTransportCtor === 'function') {
      try {
        const wt = new this.WebTransportCtor(this.webTransportUrl, this.webTransportOptions);
        await wt.ready;
        this.transport = wt;
        this.writer = wt.datagrams.writable.getWriter();
        this.reader = wt.datagrams.readable.getReader();
        this.mode = WG_CARRIER_MODE.WEBTRANSPORT_DGRAM;
        this._pumpWebTransport();
        return { mode: this.mode, zeroHol: true };
      } catch {
        // Fall through to unordered RTCDataChannel if available
      }
    }
    if (this.fallbackDataChannel) {
      if (this.fallbackDataChannel.ordered === true) {
        throw new Error('Fallback RTCDataChannel must be unordered (ordered: false) for WireGuard');
      }
      this.mode = WG_CARRIER_MODE.WEBRTC_UNORDERED;
      this.fallbackDataChannel.binaryType = 'arraybuffer';
      this.fallbackDataChannel.onmessage = (ev) => {
        this._handleUnderlayBytes(new Uint8Array(ev.data));
      };
      return { mode: this.mode, zeroHol: true };
    }
    throw new Error('No WebTransport or unordered RTCDataChannel carrier available');
  }

  async _pumpWebTransport() {
    try {
      while (!this.closed && this.reader) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          this._handleUnderlayBytes(value instanceof Uint8Array ? value : new Uint8Array(value));
        }
      }
    } catch {
      // Transport closed
    }
  }

  async _sendRaw(bytes) {
    if (this.closed) throw new Error('Bridge is closed');
    if (this.mode === WG_CARRIER_MODE.WEBTRANSPORT_DGRAM) {
      await this.writer.write(bytes);
    } else if (this.mode === WG_CARRIER_MODE.WEBRTC_UNORDERED) {
      this.fallbackDataChannel.send(bytes);
    } else {
      throw new Error('Bridge not connected');
    }
    this.txPackets += 1;
  }

  _handleUnderlayBytes(rawBytes) {
    try {
      const res = this.wg.receiveUnderlayPacket(this.remotePublicKeyHex, rawBytes);
      this.rxPackets += 1;
      if (res.kind === 'handshake-response' && res.packet) {
        this._sendRaw(res.packet).catch(() => {});
      } else if (res.kind === 'transport-data' && res.plaintext) {
        this.onPlaintext?.(res.plaintext);
      }
    } catch {
      // Fail-closed: drop tampered or replayed WireGuard frame
      this.droppedPackets += 1;
    }
  }

  async initiateHandshake() {
    const init = this.wg.initiateHandshake(this.remotePublicKeyHex);
    await this._sendRaw(init.packet);
    return init;
  }

  async sendPlaintext(bytes) {
    const pkt = this.wg.sendToOverlayIp(this.remoteOverlayIp, bytes);
    await this._sendRaw(pkt.packet);
    return pkt;
  }

  async close() {
    this.closed = true;
    try { await this.writer?.close?.(); } catch {}
    try { await this.reader?.cancel?.(); } catch {}
    try { this.transport?.close?.(); } catch {}
  }
}
