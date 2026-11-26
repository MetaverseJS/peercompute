/**
 * @fileoverview ExoMux `[ Network ]` Tree Adapter & Key-Stripping Normalizer
 * (directly modeled on `exotui/packages/exomux/tailnet.ts` + `TreeController`).
 *
 * Enforces strict bounded quotas (`WG_NETWORK_LIMITS`), strips ALL private keys /
 * seeds / secrets before any state reaches the UI renderer, and builds a flat/tree
 * model with color-blind-safe status glyphs (`●` direct, `◐` relay, `○` offline).
 */

export const WG_NETWORK_LIMITS = Object.freeze({
  networks: 32,
  membersPerNetwork: 256,
  friends: 256,
  hostedPackages: 128,
  label: 48,
  ip: 45,
  activity: 64
});

export const STATUS_GLYPHS = Object.freeze({
  local: '●',
  'direct-webrtc': '●',
  'turn-relay': '◐',
  'ws-relay': '◐',
  relay: '◐',
  offline: '○'
});

function clampText(value, max) {
  const s = String(value ?? '').replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').trim();
  return s.length <= max ? s : s.slice(0, Math.max(0, max - 1)) + '…';
}

export function statusGlyph(online, path) {
  if (!online) return STATUS_GLYPHS.offline;
  return STATUS_GLYPHS[path] || STATUS_GLYPHS['direct-webrtc'];
}

/**
 * Normalize live eXoPute network, friend, and hosted-package summaries into a strictly
 * sanitized ExoMux-compatible TreeNode hierarchy (zero secrets ever leave this boundary!).
 */
export function buildNetworkTreeModel({
  networks = [],
  friends = [],
  hosting = { owned: [], coHosted: [], totalCoHostedBytes: 0, maxTotalHostedBytes: 0 },
  filter = ''
} = {}) {
  const query = clampText(filter, 64).toLowerCase();
  const matches = (...parts) => !query || parts.some((p) => String(p || '').toLowerCase().includes(query));

  // 1. Friends group
  const safeFriends = (friends || []).slice(0, WG_NETWORK_LIMITS.friends).map((f) => ({
    identityPubKey: clampText(f.identityPubKey, 64),
    username: clampText(f.username || 'friend', WG_NETWORK_LIMITS.label),
    tier: clampText(f.tier || 'friend', 24),
    online: Boolean(f.online),
    path: clampText(f.path || (f.online ? 'direct-webrtc' : 'offline'), 24),
    activity: clampText(f.activity || '', WG_NETWORK_LIMITS.activity),
    rttMs: Number.isFinite(f.rttMs) ? Math.max(0, Math.round(f.rttMs)) : 0,
    coHostQuotaBytes: Number.isFinite(f.coHostQuotaBytes) ? Math.max(0, f.coHostQuotaBytes) : 0
  }));

  const filteredFriends = safeFriends.filter((f) => matches(f.username, f.tier, f.activity));
  const onlineFriends = filteredFriends.filter((f) => f.online);
  const offlineFriends = filteredFriends.filter((f) => !f.online);

  const friendNodes = [
    ...onlineFriends.map((f) => ({
      id: `friend:${f.identityPubKey}`,
      kind: 'friend',
      label: `${statusGlyph(true, f.path)} ${f.username}${f.activity ? ` · ${f.activity}` : ''}`,
      status: f.path.includes('relay') ? 'relay' : 'online',
      meta: { identityPubKey: f.identityPubKey, username: f.username, tier: f.tier, coHostQuotaBytes: f.coHostQuotaBytes },
      children: [
        { id: `act:friend-chat:${f.identityPubKey}`, kind: 'action', action: 'friend-chat', label: 'Chat', meta: f },
        { id: `act:friend-video:${f.identityPubKey}`, kind: 'action', action: 'friend-video', label: 'Video Call / Screenshare', meta: f },
        { id: `act:friend-browse:${f.identityPubKey}`, kind: 'action', action: 'friend-browse', label: 'Browse Hosted Files', meta: f },
        { id: `act:friend-quota:${f.identityPubKey}`, kind: 'action', action: 'friend-quota', label: `Co-Host Quota (${Math.round(f.coHostQuotaBytes / (1024 * 1024))} MB)`, meta: f },
        { id: `act:friend-remove:${f.identityPubKey}`, kind: 'action', action: 'friend-remove', label: 'Remove Friend', meta: f }
      ]
    })),
    ...offlineFriends.map((f) => ({
      id: `friend:${f.identityPubKey}`,
      kind: 'friend',
      label: `${STATUS_GLYPHS.offline} ${f.username} (${f.tier})`,
      status: 'offline',
      meta: { identityPubKey: f.identityPubKey, username: f.username, tier: f.tier, coHostQuotaBytes: f.coHostQuotaBytes },
      children: [
        { id: `act:friend-browse:${f.identityPubKey}`, kind: 'action', action: 'friend-browse', label: 'Browse Co-Hosted Files', meta: f },
        { id: `act:friend-quota:${f.identityPubKey}`, kind: 'action', action: 'friend-quota', label: `Co-Host Quota (${Math.round(f.coHostQuotaBytes / (1024 * 1024))} MB)`, meta: f },
        { id: `act:friend-remove:${f.identityPubKey}`, kind: 'action', action: 'friend-remove', label: 'Remove Friend', meta: f }
      ]
    }))
  ];

  // 2. WireGuard Networks group
  const networkNodes = (networks || []).slice(0, WG_NETWORK_LIMITS.networks).map((net) => {
    const members = (net.members || []).slice(0, WG_NETWORK_LIMITS.membersPerNetwork)
      .filter((m) => matches(net.name, m.username, m.label, m.overlayIpv4, m.deviceName))
      .map((m) => ({
        identityPubKey: clampText(m.identityPubKey, 64),
        deviceId: clampText(m.deviceId, 64),
        username: clampText(m.username || m.label || 'peer', WG_NETWORK_LIMITS.label),
        overlayIpv4: clampText(m.overlayIpv4 || '', WG_NETWORK_LIMITS.ip),
        deviceWGPubKeyHex: clampText(m.deviceWGPubKeyHex || '', 64),
        isSelf: Boolean(m.isSelf),
        online: Boolean(m.online),
        established: Boolean(m.established),
        path: clampText(m.path || 'offline', 24),
        rttMs: Number.isFinite(m.rttMs) ? Math.max(0, Math.round(m.rttMs)) : 0
      }));

    const onlineCount = members.filter((m) => m.online).length;
    return {
      id: `net:${clampText(net.networkId, 64)}`,
      kind: 'network',
      label: `${clampText(net.name, WG_NETWORK_LIMITS.label)} (${onlineCount}/${members.length} · ${clampText(net.cidr, 24)})`,
      expanded: true,
      meta: { networkId: net.networkId, name: net.name, epoch: net.epoch, isFounder: Boolean(net.isFounder) },
      children: [
        ...members.map((m) => ({
          id: `peer:${net.networkId}:${m.deviceId}`,
          kind: 'wg-peer',
          status: m.online ? (m.path.includes('relay') ? 'relay' : 'online') : 'offline',
          label: `${statusGlyph(m.online, m.path)} ${m.username}${m.isSelf ? ' (This device)' : ''} · ${m.overlayIpv4}${m.rttMs ? ` · ${m.rttMs}ms` : ''}`,
          meta: { networkId: net.networkId, ...m },
          children: m.isSelf ? [
            { id: `act:copy-ip:${m.deviceId}`, kind: 'action', action: 'copy-ip', label: `Copy IP (${m.overlayIpv4})`, meta: m }
          ] : [
            { id: `act:wg-handshake:${net.networkId}:${m.deviceId}`, kind: 'action', action: 'wg-handshake', label: m.established ? 'Tunnel Active (Re-key)' : 'Connect WASM WireGuard', meta: { networkId: net.networkId, ...m } },
            { id: `act:wg-chat:${net.networkId}:${m.deviceId}`, kind: 'action', action: 'wg-chat', label: 'Chat', meta: { networkId: net.networkId, ...m } },
            { id: `act:wg-video:${net.networkId}:${m.deviceId}`, kind: 'action', action: 'wg-video', label: 'Video Call', meta: { networkId: net.networkId, ...m } },
            { id: `act:wg-screen:${net.networkId}:${m.deviceId}`, kind: 'action', action: 'wg-screen', label: 'Screenshare', meta: { networkId: net.networkId, ...m } },
            { id: `act:wg-sendfile:${net.networkId}:${m.deviceId}`, kind: 'action', action: 'wg-sendfile', label: 'Send File...', meta: { networkId: net.networkId, ...m } },
            ...(net.isFounder ? [{ id: `act:wg-revoke:${net.networkId}:${m.deviceId}`, kind: 'action', action: 'wg-revoke', label: 'Revoke Peer', meta: { networkId: net.networkId, ...m } }] : [])
          ]
        })),
        ...(net.isFounder ? [{
          id: `act:wg-mint-invite:${net.networkId}`,
          kind: 'action',
          action: 'wg-mint-invite',
          label: '[+ Mint Single-Use GUID Invite Link]',
          meta: { networkId: net.networkId }
        }] : [])
      ]
    };
  });

  // 3. Hosted / Co-Hosted Content group
  const ownedNodes = (hosting?.owned || []).slice(0, WG_NETWORK_LIMITS.hostedPackages)
    .filter((p) => matches(p.title, p.visibility, p.packageId))
    .map((p) => ({
      id: `pkg-own:${p.packageId}`,
      kind: 'hosted-package',
      status: 'online',
      label: `● [Mine] ${clampText(p.title, WG_NETWORK_LIMITS.label)} (${p.visibility} · ${Math.max(1, Math.round(p.totalBytes / 1024))} KB)`,
      meta: { packageId: p.packageId, artifactCid: p.artifactCid, owned: true }
    }));
  const coHostedNodes = (hosting?.coHosted || []).slice(0, WG_NETWORK_LIMITS.hostedPackages)
    .filter((p) => matches(p.title, p.authorUsername, p.packageId))
    .map((p) => ({
      id: `pkg-co:${p.packageId}`,
      kind: 'hosted-package',
      status: 'relay',
      label: `◐ [${clampText(p.authorUsername || 'friend', 20)}] ${clampText(p.title, WG_NETWORK_LIMITS.label)} (${Math.max(1, Math.round(p.bytes / 1024))} KB)`,
      meta: { packageId: p.packageId, artifactCid: p.artifactCid, owned: false }
    }));

  return [
    {
      id: 'group:friends',
      kind: 'group',
      label: `Friends (${onlineFriends.length} online / ${safeFriends.length})`,
      expanded: true,
      children: friendNodes.length ? friendNodes : [{ id: 'note:no-friends', kind: 'note', note: true, label: 'No friends yet — click [+ Friend]' }]
    },
    {
      id: 'group:networks',
      kind: 'group',
      label: `WireGuard Networks (${networkNodes.length})`,
      expanded: true,
      children: networkNodes.length ? networkNodes : [{ id: 'note:no-nets', kind: 'note', note: true, label: 'No WG networks — click [+ New Net]' }]
    },
    {
      id: 'group:hosting',
      kind: 'group',
      label: `Hosted Content (${ownedNodes.length} mine · ${coHostedNodes.length} co-hosted)`,
      expanded: true,
      children: [...ownedNodes, ...coHostedNodes].length
        ? [...ownedNodes, ...coHostedNodes]
        : [{ id: 'note:no-hosted', kind: 'note', note: true, label: 'Publish a VFS folder or co-host a friend' }]
    }
  ];
}
