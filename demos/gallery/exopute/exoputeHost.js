/**
 * @fileoverview eXoPute Multi-Window ExoWebTUI Desktop Suite.
 *
 * Mounts 4 retro-terminal native ExoWebTUI desktop windows inside `demos/gallery/desktop.js`:
 *   1. `[ Network ]`  (ExoMux-style tree: Friends, WASM WireGuard Networks, Hosted Content)
 *   2. `[ Vault ]`    (Seed-phrase identity, Argon2id unlock, changeable username/password, 6-digit SAS live clone)
 *   3. `[ Files ]`    (Encrypted VFS folder/file explorer, text editor, publish package, 2-browser live backup sync)
 *   4. `[ Comms ]`    (WG E2EE chat, file drop, WG-authenticated WebRTC video/screenshare, CubeChat-style hosted browser)
 */

import { loadWireGuardWasm } from '../../../packages/exopute-wireguard-wasm/src/wireguardWasm.js';
import {
  KDF_PROFILES,
  IdentityVaultManager,
  EncryptedVfs,
  WireGuardMeshManager,
  FriendsAndHostingManager,
  buildNetworkTreeModel,
  bytesToUtf8
} from '../../../peercompute/src/peercompute/exopute.js';
import { ExoputeTransportBridge } from './transportBridge.js';

const STYLE_ATTR = 'data-exopute-desktop-css';
const THEME_ATTR = 'data-exopute-theme-css';

const BASE_CSS = `
.exo-pane {
  display: flex; flex-direction: column; height: 100%; width: 100%;
  box-sizing: border-box; overflow: hidden;
  background: var(--exo-surface, #0c1218);
  color: var(--exo-text, #d8f4ee);
  font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.exo-bar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  padding: 6px 8px; border-bottom: 1px solid var(--exo-border, #28404a);
  background: var(--exo-bg, #090e13);
}
.exo-scroll { flex: 1; min-height: 0; overflow: auto; padding: 8px; }
.exo-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; flex-wrap: wrap; }
.exo-btn {
  font: inherit; color: var(--exo-accent, #7adbd2); background: transparent;
  border: 1px solid var(--exo-border, #2e4b56); padding: 3px 7px; cursor: pointer;
}
.exo-btn:hover { background: var(--exo-surface-strong, #16242d); }
.exo-btn-primary {
  background: var(--exo-accent, #7adbd2); color: var(--exo-bg, #090e13);
  border-color: var(--exo-accent, #7adbd2); font-weight: 700;
}
.exo-input, .exo-textarea, .exo-select {
  font: inherit; color: var(--exo-text, #d8f4ee);
  background: var(--exo-bg, #090e13);
  border: 1px solid var(--exo-border, #2e4b56);
  padding: 4px 6px; box-sizing: border-box;
}
.exo-input { min-width: 0; flex: 1; }
.exo-textarea { width: 100%; min-height: 150px; flex: 1; resize: none; }
.exo-tree-item {
  display: flex; align-items: center; justify-content: space-between;
  padding: 2px 4px; cursor: pointer; user-select: none; border-radius: 2px;
}
.exo-tree-item:hover { background: var(--exo-surface-strong, #16242d); }
.exo-tree-group { font-weight: 700; color: var(--exo-accent, #7adbd2); margin-top: 6px; }
.exo-tree-note { color: var(--exo-muted, #7a98a0); font-style: italic; cursor: default; }
.exo-tree-action { color: var(--exo-accent, #7adbd2); }
.exo-status-online { color: #7ef5a2; }
.exo-status-relay { color: #f6d365; }
.exo-status-offline { color: var(--exo-muted, #7a98a0); }
.exo-box {
  border: 1px solid var(--exo-border, #2e4b56); padding: 8px; margin-bottom: 8px;
  background: var(--exo-bg, #090e13);
}
.exo-muted { color: var(--exo-muted, #7a98a0); }
.exo-code {
  word-break: break-all; padding: 6px; background: rgba(0,0,0,0.35);
  border: 1px dashed var(--exo-border, #2e4b56); margin: 4px 0; user-select: all;
}
.exo-split { display: grid; grid-template-columns: minmax(150px, 38%) 1fr; gap: 8px; flex: 1; min-height: 0; }
.exo-media-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.exo-media-grid video { width: 100%; max-height: 180px; background: #000; border: 1px solid var(--exo-border, #2e4b56); }
.exo-log {
  border-top: 1px solid var(--exo-border, #28404a);
  max-height: 78px; overflow: auto; padding: 4px 8px;
  font-size: 11px; color: var(--exo-muted, #7a98a0);
  background: var(--exo-bg, #090e13);
}
`;

function rgb(arr, fallback) {
  return Array.isArray(arr) ? `rgb(${arr[0]}, ${arr[1]}, ${arr[2]})` : fallback;
}

function ensureStyles(theme) {
  if (!document.head.querySelector(`style[${STYLE_ATTR}]`)) {
    const el = document.createElement('style');
    el.setAttribute(STYLE_ATTR, '1');
    el.textContent = BASE_CSS;
    document.head.append(el);
  }
  if (theme) {
    let tEl = document.head.querySelector(`style[${THEME_ATTR}]`);
    if (!tEl) {
      tEl = document.createElement('style');
      tEl.setAttribute(THEME_ATTR, '1');
      document.head.append(tEl);
    }
    tEl.textContent = `.exo-pane {
      --exo-bg: ${rgb(theme.background, '#090e13')};
      --exo-surface: ${rgb(theme.surface, '#0c1218')};
      --exo-surface-strong: ${rgb(theme.surfaceStrong, '#16242d')};
      --exo-border: ${rgb(theme.border, '#2e4b56')};
      --exo-text: ${rgb(theme.text, '#d8f4ee')};
      --exo-muted: ${rgb(theme.muted, '#7a98a0')};
      --exo-accent: ${rgb(theme.accent, '#7adbd2')};
    }`;
  }
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'style' && typeof v === 'string') node.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k.startsWith('data-')) node.setAttribute(k, String(v));
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export async function mountExoputeHost(host, { initialPanel = 'exopute-network', incomingFragment = '', wasmUrl = null } = {}) {
  ensureStyles(host.getTheme?.());
  const offTheme = host.onThemeChange?.((t) => ensureStyles(t));

  const resolvedWasmUrl = wasmUrl || new URL('./exopute_wireguard.wasm', import.meta.url).href;
  const wgEngine = await loadWireGuardWasm({ wasmUrl: resolvedWasmUrl });

  const vault = new IdentityVaultManager({
    kdfProfile: KDF_PROFILES.interactive
  });
  const vfs = new EncryptedVfs({ vaultManager: vault });
  const wgMesh = new WireGuardMeshManager({ vaultManager: vault, wgEngine });
  const friendsHosting = new FriendsAndHostingManager({ vaultManager: vault });

  const logs = [];
  const log = (text) => {
    const line = `[${new Date().toLocaleTimeString()}] ${text}`;
    logs.push(line);
    if (logs.length > 80) logs.shift();
    renderAll();
  };

  let activeFilter = '';
  let lastGeneratedSeed = '';
  let lastGeneratedLink = '';
  let pendingPairOffer = null;
  let pendingPairAccept = null;
  let lastSasDisplay = '';
  let activeFilePath = '';
  let editorDraft = '';
  let selectedNetId = '';
  let selectedPeerIp = '';
  let selectedFriendPub = '';
  let remoteCatalogEntries = [];
  let commsTab = 'chat';
  let localVideoStream = null;
  let remoteVideoStream = null;
  let remoteVideoFp = '';
  const collapsedTreeIds = new Set();

  const containers = new Map();

  const bridge = new ExoputeTransportBridge({
    vault,
    vfs,
    wgMesh,
    friendsHosting,
    onLog: log,
    onRemoteMediaStream: ({ stream, dtlsFingerprint }) => {
      remoteVideoStream = stream;
      remoteVideoFp = dtlsFingerprint || '';
      commsTab = 'media';
      openPanel('exopute-comms');
      renderAll();
    },
    onPairingEvent: async (evt) => {
      if (evt.kind === 'pair-accept' && pendingPairOffer && evt.pairId === pendingPairOffer.pairId) {
        const sealed = await vault.sealDeviceCloneBundle(pendingPairOffer, evt.targetEphPubB64);
        lastSasDisplay = `Confirm SAS ${sealed.sasCode} matches Browser B! Sent sealed clone bundle.`;
        bridge.sendPairingSealed(sealed);
        log(`Sent encrypted device clone bundle (SAS ${sealed.sasCode}).`);
        renderAll();
      } else if (evt.kind === 'pair-sealed' && pendingPairAccept && evt.sealedBundle?.pairId === pendingPairAccept.pairId) {
        pendingPairAccept.sealedBundle = evt.sealedBundle;
        lastSasDisplay = `Received clone bundle! Confirm SAS ${pendingPairAccept.sasCode}, enter a local password below, and click [Finish Clone].`;
        log(`Received sealed clone bundle (SAS ${pendingPairAccept.sasCode}).`);
        renderAll();
      }
    }
  });

  async function onVaultUnlocked() {
    await vfs.open();
    await wgMesh.loadPersistedNetworks();
    await friendsHosting.loadPersistedState();
    bridge.startPresenceLoop();
    const nets = wgMesh.listNetworks();
    if (!selectedNetId && nets.length) selectedNetId = nets[0].networkId;
    if (incomingFragment) {
      const frag = incomingFragment;
      incomingFragment = '';
      await handleIncomingFragment(frag);
    }
    renderAll();
  }

  async function handleIncomingFragment(rawInput) {
    if (!rawInput) return;
    const str = String(rawInput).trim();
    const hashIdx = str.indexOf('#');
    const fragment = hashIdx >= 0 ? str.slice(hashIdx) : str;
    if (!fragment) return;
    if (fragment.startsWith('#pair=v1.')) {
      pendingPairAccept = IdentityVaultManager.beginDevicePairingAccept(fragment);
      lastSasDisplay = `SAS Code: ${pendingPairAccept.sasCode} — requesting sealed identity from Browser A...`;
      bridge.sendPairingAccept(pendingPairAccept.pairId, pendingPairAccept.targetEphPubB64);
      openPanel('exopute-vault');
      log(`Started device clone pairing (SAS ${pendingPairAccept.sasCode}).`);
      renderAll();
      return;
    }
    if (!vault.isUnlocked()) {
      incomingFragment = fragment;
      openPanel('exopute-vault');
      log('Unlock or create your Identity Vault to process incoming invite link.');
      return;
    }
    if (fragment.startsWith('#wg-invite=v1.')) {
      const res = await wgMesh.redeemInviteLink(fragment);
      if (res.memberClaim) bridge.announceMemberClaim(res.memberClaim);
      if (res.admissionRequest) bridge.announceMemberClaim(res.admissionRequest);
      if (res.network) selectedNetId = res.network.networkId;
      openPanel('exopute-network');
      log(`Redeemed WireGuard GUID invite (${res.mode}).`);
    } else if (fragment.startsWith('#friend=v1.')) {
      const { friend, mutualBond } = await friendsHosting.acceptFriendLink(fragment);
      bridge.announceFriendBond(mutualBond);
      openPanel('exopute-network');
      log(`Added friend ${friend.username} (opaque presence topic active).`);
    }
    renderAll();
  }

  // --- Window 1: ExoMux-Style [ Network ] Tree ---
  function renderNetworkPane(root) {
    const state = vault.getPublicState();
    const tree = buildNetworkTreeModel({
      networks: vault.isUnlocked() ? wgMesh.listNetworks() : [],
      friends: vault.isUnlocked() ? friendsHosting.listFriends() : [],
      hosting: vault.isUnlocked() ? friendsHosting.getHostingSummary() : { owned: [], coHosted: [] },
      filter: activeFilter
    });

    const filterInput = el('input', {
      className: 'exo-input',
      type: 'search',
      placeholder: '/ filter peers, friends, networks...',
      value: activeFilter,
      'data-exo-id': 'network-filter',
      onInput: (e) => { activeFilter = e.target.value; renderNetworkPane(root); }
    });

    const bar = el('div', { className: 'exo-bar' },
      filterInput,
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'new-network',
        onClick: async () => {
          if (!vault.isUnlocked()) { openPanel('exopute-vault'); return; }
          const name = window.prompt('New WASM WireGuard network name:', 'homelab-mesh');
          if (!name) return;
          const net = await wgMesh.createNetwork({ name });
          selectedNetId = net.networkId;
          log(`Created browser-born WASM WireGuard network "${net.name}" (${net.cidr}).`);
          renderAll();
        }
      }, '+ New Net'),
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'mint-friend',
        onClick: () => {
          if (!vault.isUnlocked()) { openPanel('exopute-vault'); return; }
          const link = friendsHosting.mintFriendLink({ originUrl: location.href });
          lastGeneratedLink = link.link;
          navigator.clipboard?.writeText?.(link.link).catch(() => {});
          log(`Minted single-use GUID Friend Link (${link.inviteGuid.slice(0, 8)}…).`);
          renderAll();
        }
      }, '+ Friend'),
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'redeem-link',
        onClick: async () => {
          const raw = window.prompt('Paste #wg-invite=v1., #friend=v1., or #pair=v1. link:');
          if (!raw) return;
          const hashIdx = raw.indexOf('#');
          await handleIncomingFragment(hashIdx >= 0 ? raw.slice(hashIdx) : raw);
        }
      }, 'Join Link'),
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'connect-relay',
        onClick: () => void bridge.connectRelay()
      }, bridge.relayConnected ? '● Relay Live' : 'Relay')
    );

    const treeWrap = el('div', { className: 'exo-scroll', 'data-exo-id': 'network-tree' });

    if (lastGeneratedLink) {
      treeWrap.append(el('div', { className: 'exo-box' },
        el('div', { className: 'exo-row' },
          el('strong', {}, 'Generated Single-Use GUID Link (Fragment Only)'),
          el('button', { className: 'exo-btn', onClick: () => { lastGeneratedLink = ''; renderAll(); } }, '×')
        ),
        el('div', { className: 'exo-code', 'data-exo-id': 'generated-link' }, lastGeneratedLink)
      ));
    }

    function paintNodes(nodes, depth = 0) {
      for (const node of nodes) {
        const hasKids = Array.isArray(node.children) && node.children.length > 0;
        const expanded = hasKids && !collapsedTreeIds.has(node.id);
        const prefix = hasKids ? (expanded ? '▼ ' : '▶ ') : (node.kind === 'action' ? '├─ ' : '  ');
        const cls = [
          'exo-tree-item',
          node.kind === 'group' ? 'exo-tree-group' : '',
          node.note ? 'exo-tree-note' : '',
          node.kind === 'action' ? 'exo-tree-action' : '',
          node.status === 'online' ? 'exo-status-online' : '',
          node.status === 'relay' ? 'exo-status-relay' : '',
          node.status === 'offline' ? 'exo-status-offline' : ''
        ].filter(Boolean).join(' ');

        const row = el('div', {
          className: cls,
          style: `padding-left: ${depth * 14 + 4}px`,
          'data-exo-node': node.id,
          onClick: async () => {
            if (node.kind === 'action') {
              await handleTreeAction(node);
            } else if (hasKids) {
              if (collapsedTreeIds.has(node.id)) collapsedTreeIds.delete(node.id);
              else collapsedTreeIds.add(node.id);
              renderNetworkPane(root);
            }
          }
        }, `${prefix}${node.label}`);
        treeWrap.append(row);
        if (expanded) paintNodes(node.children, depth + 1);
      }
    }
    paintNodes(tree, 0);

    const footer = el('div', { className: 'exo-bar' },
      el('span', { className: state.unlocked ? 'exo-status-online' : 'exo-muted' },
        state.unlocked ? `● ${state.username} (${state.identityFingerprint})` : '○ Vault Locked'),
      el('button', { className: 'exo-btn', onClick: () => openPanel('exopute-vault') }, 'Vault'),
      el('button', { className: 'exo-btn', onClick: () => openPanel('exopute-files') }, 'Files'),
      el('button', { className: 'exo-btn', onClick: () => openPanel('exopute-comms') }, 'Comms')
    );

    const logEl = el('div', { className: 'exo-log' }, ...logs.slice(-6).map((l) => el('div', {}, l)));
    root.replaceChildren(el('div', { className: 'exo-pane' }, bar, treeWrap, footer, logEl));
  }

  async function handleTreeAction(node) {
    const m = node.meta || {};
    switch (node.action) {
      case 'wg-mint-invite': {
        const label = window.prompt('Individual label for single-use GUID link:', 'Alice');
        if (!label) return;
        const inv = await wgMesh.mintInviteLink({
          networkId: m.networkId,
          label,
          mode: 'presigned',
          originUrl: location.href
        });
        lastGeneratedLink = inv.link;
        navigator.clipboard?.writeText?.(inv.link).catch(() => {});
        log(`Minted single-use WG GUID invite for ${label} (${inv.assignedIpv4}).`);
        renderAll();
        break;
      }
      case 'wg-handshake': {
        wgMesh.initiatePeerHandshake(m.networkId, m.deviceWGPubKeyHex);
        log(`Initiated Rust WASM WireGuard Noise_IKpsk2 handshake with ${m.username} (${m.overlayIpv4}).`);
        renderAll();
        break;
      }
      case 'wg-chat': {
        selectedNetId = m.networkId;
        selectedPeerIp = m.overlayIpv4;
        commsTab = 'chat';
        openPanel('exopute-comms');
        renderAll();
        break;
      }
      case 'wg-video':
      case 'wg-screen': {
        selectedNetId = m.networkId;
        selectedPeerIp = m.overlayIpv4;
        commsTab = 'media';
        openPanel('exopute-comms');
        try {
          const res = await bridge.startAuthenticatedMediaCall({
            networkId: m.networkId,
            targetOverlayIp: m.overlayIpv4,
            kind: node.action === 'wg-screen' ? 'screenshare' : 'video'
          });
          localVideoStream = res.stream;
        } catch (err) {
          log(`Media call error: ${err.message}`);
        }
        renderAll();
        break;
      }
      case 'wg-sendfile': {
        const picker = el('input', {
          type: 'file',
          onChange: async () => {
            const file = picker.files?.[0];
            if (!file) return;
            const buf = new Uint8Array(await file.arrayBuffer());
            wgMesh.sendFileDrop(m.networkId, m.overlayIpv4, {
              fileName: file.name,
              bytes: buf,
              mimeType: file.type || 'application/octet-stream'
            });
            log(`Sent ${file.name} (${buf.length} B) encrypted inside WASM WireGuard to ${m.overlayIpv4}.`);
            renderAll();
          }
        });
        picker.click();
        break;
      }
      case 'wg-revoke': {
        await wgMesh.revokeMember(m.networkId, m.identityPubKey);
        log(`Revoked ${m.username}, rotated epoch & rendezvous topic, evicted from WASM WG.`);
        renderAll();
        break;
      }
      case 'copy-ip': {
        navigator.clipboard?.writeText?.(m.overlayIpv4).catch(() => {});
        log(`Copied overlay IP ${m.overlayIpv4}.`);
        break;
      }
      case 'friend-quota': {
        const mbStr = window.prompt(`Set Co-Host storage quota in MB for ${m.username}:`, '500');
        if (mbStr === null) return;
        const mb = Math.max(0, Number(mbStr) || 0);
        await friendsHosting.setFriendCoHostQuota(m.identityPubKey, { maxBytes: mb * 1024 * 1024 });
        log(`Set co-host quota for ${m.username} to ${mb} MB.`);
        renderAll();
        break;
      }
      case 'friend-browse': {
        selectedFriendPub = m.identityPubKey;
        commsTab = 'hosting';
        openPanel('exopute-comms');
        try {
          remoteCatalogEntries = await bridge.requestPeerCatalog(m.identityPubKey);
          log(`Fetched ${remoteCatalogEntries.length} hosted package(s) from ${m.username}.`);
        } catch (err) {
          log(err.message);
        }
        renderAll();
        break;
      }
      case 'friend-remove': {
        await friendsHosting.removeFriend(m.identityPubKey);
        log(`Removed friend ${m.username} and purged co-hosted blocks.`);
        renderAll();
        break;
      }
      default:
        break;
    }
  }

  // --- Window 2: [ Vault & Identity ] ---
  function renderVaultPane(root) {
    const state = vault.getPublicState();
    const scroll = el('div', { className: 'exo-scroll' });

    if (!state.hasVault) {
      const userIn = el('input', { className: 'exo-input', placeholder: 'Username (changeable)', value: 'bigdog', 'data-exo-id': 'vault-create-user' });
      const passIn = el('input', { className: 'exo-input', type: 'password', placeholder: 'Password (changeable, >= 4 chars)', 'data-exo-id': 'vault-create-pass' });
      const seedIn = el('input', { className: 'exo-input', placeholder: 'Optional: paste existing seed phrase to recover', 'data-exo-id': 'vault-recover-seed' });

      scroll.append(
        el('div', { className: 'exo-box' },
          el('strong', {}, 'Create Encrypted localStorage Identity Vault'),
          el('div', { className: 'exo-muted' }, 'Generates a checksummed seed phrase -> Ed25519 Root Identity + Certified X25519 Device WireGuard Key. Password wraps the seed via Argon2id + AES-256-GCM.'),
          el('div', { className: 'exo-row', style: 'margin-top:6px' }, userIn, passIn),
          el('div', { className: 'exo-row' }, seedIn),
          el('div', { className: 'exo-row' },
            el('button', {
              className: 'exo-btn exo-btn-primary',
              'data-exo-action': 'vault-create',
              onClick: async () => {
                try {
                  const res = await vault.createVault({
                    username: userIn.value,
                    password: passIn.value,
                    seedPhrase: seedIn.value.trim() || null
                  });
                  lastGeneratedSeed = res.seedPhrase;
                  await onVaultUnlocked();
                  log(`Created encrypted identity vault for ${res.state.username} (${res.state.identityFingerprint}).`);
                } catch (err) {
                  log(`Vault error: ${err.message}`);
                }
              }
            }, 'Create / Recover Identity')
          )
        )
      );
    } else if (!state.unlocked) {
      const passIn = el('input', { className: 'exo-input', type: 'password', placeholder: 'Vault password', 'data-exo-id': 'vault-unlock-pass' });
      scroll.append(
        el('div', { className: 'exo-box' },
          el('strong', {}, `Unlock Vault: ${state.username} (${state.identityFingerprint})`),
          el('div', { className: 'exo-row', style: 'margin-top:6px' },
            passIn,
            el('button', {
              className: 'exo-btn exo-btn-primary',
              'data-exo-action': 'vault-unlock',
              onClick: async () => {
                try {
                  await vault.unlockVault({ password: passIn.value });
                  await onVaultUnlocked();
                  log(`Unlocked vault for ${vault.getPublicState().username}.`);
                } catch (err) {
                  log(`Unlock failed: ${err.message}`);
                }
              }
            }, 'Unlock')
          )
        )
      );
    } else {
      const newUserIn = el('input', { className: 'exo-input', value: state.username, placeholder: 'New username', 'data-exo-id': 'vault-new-user' });
      const curPassIn = el('input', { className: 'exo-input', type: 'password', placeholder: 'Current password', 'data-exo-id': 'vault-cur-pass' });
      const newPassIn = el('input', { className: 'exo-input', type: 'password', placeholder: 'New password', 'data-exo-id': 'vault-new-pass' });

      scroll.append(
        el('div', { className: 'exo-box' },
          el('div', { className: 'exo-row' },
            el('strong', { className: 'exo-status-online' }, `● Unlocked: ${state.username}`),
            el('span', { className: 'exo-muted' }, `Root ID: ${state.identityFingerprint} · Rev ${state.profileRevision}`),
            el('button', { className: 'exo-btn', 'data-exo-action': 'vault-lock', onClick: () => { vault.lockVault(); bridge.stopPresenceLoop(); renderAll(); } }, 'Lock Vault')
          ),
          el('div', { className: 'exo-muted' }, `Device WG PubKey: ${state.deviceWGPubKeyHex.slice(0, 24)}…`),
          lastGeneratedSeed ? el('div', { className: 'exo-code', 'data-exo-id': 'vault-seed-display' }, `BACKUP SEED PHRASE (write down offline): ${lastGeneratedSeed}`) : null
        ),
        el('div', { className: 'exo-box' },
          el('strong', {}, 'Change Username (Zero Root Key Change)'),
          el('div', { className: 'exo-row', style: 'margin-top:4px' },
            newUserIn,
            el('button', {
              className: 'exo-btn',
              'data-exo-action': 'change-username',
              onClick: () => {
                const p = vault.changeUsername(newUserIn.value);
                log(`Updated signed ProfileRecord username -> ${p.username} (rev ${p.revision}).`);
                renderAll();
              }
            }, 'Update Username')
          )
        ),
        el('div', { className: 'exo-box' },
          el('strong', {}, 'Change Password (Argon2id KEK Re-Wrap Only)'),
          el('div', { className: 'exo-row', style: 'margin-top:4px' },
            curPassIn,
            newPassIn,
            el('button', {
              className: 'exo-btn',
              'data-exo-action': 'change-password',
              onClick: async () => {
                try {
                  await vault.changePassword({ currentPassword: curPassIn.value, newPassword: newPassIn.value });
                  curPassIn.value = '';
                  newPassIn.value = '';
                  log('Password rotated cleanly (root key & WireGuard keys unchanged).');
                  renderAll();
                } catch (err) {
                  log(`Password change failed: ${err.message}`);
                }
              }
            }, 'Rotate Password')
          )
        ),
        el('div', { className: 'exo-box' },
          el('strong', {}, 'Live Multi-Browser Cloning (6-Digit SAS)'),
          el('div', { className: 'exo-row', style: 'margin-top:4px' },
            el('button', {
              className: 'exo-btn',
              'data-exo-action': 'clone-offer',
              onClick: () => {
                pendingPairOffer = vault.createDevicePairingOffer({ originUrl: location.href });
                lastGeneratedLink = pendingPairOffer.link;
                navigator.clipboard?.writeText?.(pendingPairOffer.link).catch(() => {});
                log('Created 5-min browser clone pairing link (open on Browser B).');
                renderAll();
              }
            }, 'Clone to Another Browser'),
            el('button', {
              className: 'exo-btn',
              'data-exo-action': 'sync-vfs-now',
              onClick: () => void bridge.broadcastVfsSelfSync()
            }, 'Backup / Sync Files Now')
          )
        )
      );
    }

    if (lastSasDisplay || pendingPairAccept) {
      const clonePassIn = el('input', { className: 'exo-input', type: 'password', placeholder: 'New local password for this browser' });
      scroll.append(el('div', { className: 'exo-box' },
        el('strong', {}, 'Device Cloning Handshake'),
        el('div', { className: 'exo-code' }, lastSasDisplay || `SAS: ${pendingPairAccept?.sasCode}`),
        pendingPairAccept?.sealedBundle ? el('div', { className: 'exo-row' },
          clonePassIn,
          el('button', {
            className: 'exo-btn exo-btn-primary',
            onClick: async () => {
              await vault.completeDeviceClone(pendingPairAccept, pendingPairAccept.sealedBundle, { newPassword: clonePassIn.value });
              pendingPairAccept = null;
              lastSasDisplay = '';
              await onVaultUnlocked();
              log('Identity cloned cleanly to this browser with distinct certified DeviceWGKey!');
            }
          }, 'Finish Clone')
        ) : null
      ));
    }

    root.replaceChildren(el('div', { className: 'exo-pane' }, scroll));
  }

  // --- Window 3: [ Files & Editor ] (Encrypted VFS) ---
  function renderFilesPane(root) {
    if (!vault.isUnlocked()) {
      root.replaceChildren(el('div', { className: 'exo-pane' },
        el('div', { className: 'exo-scroll' },
          el('div', { className: 'exo-box' },
            'Unlock your Identity Vault first to decrypt your local virtual filesystem. ',
            el('button', { className: 'exo-btn exo-btn-primary', onClick: () => openPanel('exopute-vault') }, 'Open Vault')
          )
        )
      ));
      return;
    }

    const entries = vfs.listAllEntries();
    const bar = el('div', { className: 'exo-bar' },
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'vfs-mkdir',
        onClick: async () => {
          const p = window.prompt('New folder path (e.g. /notes):', '/notes');
          if (!p) return;
          await vfs.mkdir(p);
          log(`Created encrypted folder ${p}.`);
          renderAll();
        }
      }, '+ Folder'),
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'vfs-newfile',
        onClick: async () => {
          const p = window.prompt('New file path (e.g. /notes/hello.md):', '/notes/hello.md');
          if (!p) return;
          await vfs.writeFile(p, '# New Encrypted Note\n');
          activeFilePath = p;
          editorDraft = '# New Encrypted Note\n';
          log(`Created encrypted file ${p}.`);
          renderAll();
        }
      }, '+ File'),
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'vfs-publish',
        onClick: async () => {
          const fileEntries = entries.filter((e) => e.type === 'file');
          if (!fileEntries.length) { log('Create at least one file before publishing.'); return; }
          const title = window.prompt('Hosted package title:', 'My ExoPute Bundle');
          if (!title) return;
          const visibility = window.prompt('Visibility ("public" or "friends"):', 'friends') || 'friends';
          const files = [];
          for (const f of fileEntries) {
            files.push({ path: f.path.replace(/^\/+/, ''), content: await vfs.readFile(f.path), mediaType: f.mimeType });
          }
          const pkg = await friendsHosting.publishPackage({ title, files, visibility, allowCoHosting: true });
          log(`Published CubeChat-style artifact "${pkg.title}" (${pkg.artifactCid.slice(0, 14)}…, ${visibility}).`);
          renderAll();
        }
      }, 'Publish / Host'),
      el('button', {
        className: 'exo-btn',
        'data-exo-action': 'vfs-sync',
        onClick: () => void bridge.broadcastVfsSelfSync()
      }, 'Sync to Browsers')
    );

    const listEl = el('div', { className: 'exo-box', style: 'overflow:auto; margin:0', 'data-exo-id': 'vfs-list' });
    for (const item of entries) {
      if (item.path === '/') continue;
      listEl.append(el('div', {
        className: 'exo-tree-item',
        'data-exo-path': item.path,
        onClick: async () => {
          if (item.type === 'file') {
            activeFilePath = item.path;
            editorDraft = await vfs.readTextFile(item.path);
            renderFilesPane(root);
          }
        }
      }, `${item.type === 'dir' ? '📁 ' : '📄 '}${item.path}${item.type === 'file' ? ` (${item.size} B)` : ''}`));
    }

    const editorArea = el('textarea', {
      className: 'exo-textarea',
      'data-exo-id': 'vfs-editor',
      placeholder: 'Select or create an encrypted file to edit...',
      onInput: (e) => { editorDraft = e.target.value; }
    });
    editorArea.value = editorDraft;

    const editorPane = el('div', { style: 'display:flex; flex-direction:column; gap:6px; min-height:0;' },
      el('div', { className: 'exo-row' },
        el('strong', {}, activeFilePath || 'No file open'),
        activeFilePath ? el('button', {
          className: 'exo-btn exo-btn-primary',
          'data-exo-action': 'vfs-save',
          onClick: async () => {
            await vfs.writeFile(activeFilePath, editorDraft);
            log(`Encrypted & saved ${activeFilePath} (${editorDraft.length} chars).`);
            renderAll();
          }
        }, 'Save Encrypted') : null,
        activeFilePath ? el('button', {
          className: 'exo-btn',
          onClick: async () => {
            const p = activeFilePath;
            await vfs.remove(p);
            activeFilePath = '';
            editorDraft = '';
            log(`Deleted ${p}.`);
            renderAll();
          }
        }, 'Delete') : null
      ),
      editorArea
    );

    root.replaceChildren(el('div', { className: 'exo-pane' }, bar,
      el('div', { className: 'exo-scroll', style: 'display:flex; flex-direction:column;' },
        el('div', { className: 'exo-split' }, listEl, editorPane)
      )
    ));
  }

  // --- Window 4: [ Comms, Media & Hosted Content Browser ] ---
  function renderCommsPane(root) {
    const bar = el('div', { className: 'exo-bar' },
      el('button', { className: `exo-btn ${commsTab === 'chat' ? 'exo-btn-primary' : ''}`, onClick: () => { commsTab = 'chat'; renderCommsPane(root); } }, 'WG Chat & Drops'),
      el('button', { className: `exo-btn ${commsTab === 'media' ? 'exo-btn-primary' : ''}`, onClick: () => { commsTab = 'media'; renderCommsPane(root); } }, 'Video / Screen'),
      el('button', { className: `exo-btn ${commsTab === 'hosting' ? 'exo-btn-primary' : ''}`, onClick: () => { commsTab = 'hosting'; renderCommsPane(root); } }, 'Hosted Browser')
    );

    const body = el('div', { className: 'exo-scroll' });

    if (commsTab === 'chat') {
      const msgs = selectedNetId ? (wgMesh.chatLog.get(selectedNetId) || []) : [];
      const drops = selectedNetId ? (wgMesh.receivedFiles.get(selectedNetId) || []) : [];
      const chatInput = el('input', {
        className: 'exo-input',
        placeholder: selectedPeerIp ? `Encrypted WG message to ${selectedPeerIp}...` : 'Select a peer in [ Network ] -> Chat',
        'data-exo-id': 'wg-chat-input'
      });
      body.append(
        el('div', { className: 'exo-box' },
          el('div', { className: 'exo-muted' }, selectedNetId ? `Target: ${selectedPeerIp || '(pick peer)'} on ${selectedNetId}` : 'Create/join a WireGuard network first.'),
          ...msgs.map((m) => el('div', {}, `[${m.fromUsername || 'peer'}] ${m.text}`)),
          drops.length ? el('div', { className: 'exo-muted', style: 'margin-top:6px' }, `Received File Drops: ${drops.map((d) => `${d.fileName} (${d.size} B ✓)`).join(', ')}`) : null
        ),
        el('div', { className: 'exo-row' },
          chatInput,
          el('button', {
            className: 'exo-btn exo-btn-primary',
            'data-exo-action': 'wg-chat-send',
            onClick: () => {
              if (!selectedNetId || !selectedPeerIp || !chatInput.value.trim()) return;
              try {
                wgMesh.sendChatMessage(selectedNetId, selectedPeerIp, chatInput.value.trim());
                chatInput.value = '';
                renderAll();
              } catch (err) {
                log(`Send failed (run WASM Handshake first): ${err.message}`);
              }
            }
          }, 'Send E2EE')
        )
      );
    } else if (commsTab === 'media') {
      const localVid = el('video', { autoplay: true, muted: true, playsinline: true });
      const remoteVid = el('video', { autoplay: true, playsinline: true });
      if (localVideoStream) localVid.srcObject = localVideoStream;
      if (remoteVideoStream) remoteVid.srcObject = remoteVideoStream;
      body.append(
        el('div', { className: 'exo-box' },
          el('div', {}, 'WireGuard-Authenticated Native WebRTC Videochat & Screensharing'),
          el('div', { className: 'exo-muted' }, remoteVideoFp ? `✓ Verified DTLS-SRTP Fingerprint: ${remoteVideoFp}` : 'Launch Video Call or Screenshare from any established peer in [ Network ].'),
          el('div', { className: 'exo-media-grid' }, localVid, remoteVid)
        )
      );
    } else {
      body.append(
        el('div', { className: 'exo-box' },
          el('strong', {}, 'CubeChat-Style Peer Hosted Packages (Manifest-First Verified)'),
          remoteCatalogEntries.length === 0
            ? el('div', { className: 'exo-muted' }, 'Click [ Browse Hosted Files ] on an online friend in [ Network ] to query their signed catalog.')
            : null,
          ...remoteCatalogEntries.map((entry) => el('div', { className: 'exo-box' },
            el('div', {}, `${entry.title} — by ${entry.authorUsername} (${entry.fileCount} files · ${Math.max(1, Math.round(entry.totalBytes / 1024))} KB)`),
            el('div', { className: 'exo-muted' }, `CID: ${entry.artifactCid}`),
            el('div', { className: 'exo-row', style: 'margin-top:4px' },
              el('button', {
                className: 'exo-btn',
                onClick: async () => {
                  const fetched = await FriendsAndHostingManager.fetchVerifiedPackage(
                    entry,
                    (cid) => bridge.requestPeerBlock(selectedFriendPub, cid)
                  );
                  for (const f of fetched.files) {
                    await vfs.writeFile(`/downloads/${entry.packageId}/${f.path}`, f.bytes, { mimeType: f.mediaType });
                  }
                  log(`Downloaded & verified ${fetched.files.length} file(s) into /downloads/${entry.packageId}/`);
                  renderAll();
                }
              }, 'Download to VFS'),
              el('button', {
                className: 'exo-btn exo-btn-primary',
                onClick: async () => {
                  try {
                    await friendsHosting.coHostPackage(
                      entry,
                      (cid) => bridge.requestPeerBlock(selectedFriendPub, cid)
                    );
                    log(`Pinned & co-hosting "${entry.title}" with secondary provider proof!`);
                    renderAll();
                  } catch (err) {
                    log(`Co-host failed: ${err.message}`);
                  }
                }
              }, 'Pin & Co-Host')
            )
          ))
        )
      );
    }

    root.replaceChildren(el('div', { className: 'exo-pane' }, bar, body));
  }

  function renderAll() {
    if (containers.has('exopute-network')) renderNetworkPane(containers.get('exopute-network'));
    if (containers.has('exopute-vault')) renderVaultPane(containers.get('exopute-vault'));
    if (containers.has('exopute-files')) renderFilesPane(containers.get('exopute-files'));
    if (containers.has('exopute-comms')) renderCommsPane(containers.get('exopute-comms'));
  }

  vault.onChange(renderAll);
  vfs.onChange(renderAll);
  wgMesh.onChange(renderAll);
  friendsHosting.onChange(renderAll);

  const WINDOW_SPECS = {
    'exopute-network': { title: 'eXoPute [ Network ]', width: 42, height: 34, minWidth: 26, minHeight: 14 },
    'exopute-vault': { title: 'eXoPute [ Vault & Identity ]', width: 62, height: 28, minWidth: 34, minHeight: 14 },
    'exopute-files': { title: 'eXoPute [ Encrypted Files ]', width: 72, height: 30, minWidth: 36, minHeight: 14 },
    'exopute-comms': { title: 'eXoPute [ Comms & Hosting ]', width: 64, height: 28, minWidth: 34, minHeight: 14 }
  };

  function openPanel(panelId) {
    const spec = WINDOW_SPECS[panelId];
    if (!spec) return;
    if (containers.has(panelId)) {
      host.focusWindow?.(panelId);
      renderAll();
      return;
    }
    const body = host.getBodyBounds?.() || { column: 0, row: 1, width: 120, height: 38 };
    const col = panelId === 'exopute-network'
      ? body.column + 1
      : body.column + Math.min(44, Math.max(2, Math.floor(body.width * 0.34)));
    host.openNativeWindow({
      id: panelId,
      title: spec.title,
      width: Math.min(spec.width, Math.max(26, body.width - 2)),
      height: Math.min(spec.height, Math.max(12, body.height - 2)),
      minWidth: spec.minWidth,
      minHeight: spec.minHeight,
      rect: {
        column: col,
        row: body.row + 1,
        width: Math.min(spec.width, Math.max(26, body.width - col)),
        height: Math.min(spec.height, Math.max(12, body.height - 2))
      },
      onMount(bodyEl) {
        containers.set(panelId, bodyEl);
        renderAll();
      },
      onClose() {
        containers.delete(panelId);
      }
    });
  }

  // Expose live controller on window for headless E2E validation & debugging (zero private keys exposed)
  if (typeof window !== 'undefined') {
    window.__exopute = {
      openPanel,
      handleIncomingFragment,
      getVaultState: () => vault.getPublicState(),
      listNetworks: () => wgMesh.listNetworks(),
      listFriends: () => friendsHosting.listFriends(),
      getHostingSummary: () => friendsHosting.getHostingSummary(),
      listVfsPaths: () => (vault.isUnlocked() ? vfs.listAllEntries().map((e) => e.path) : []),
      // Direct safe action hooks for E2E & power-user scripting
      vault,
      vfs,
      wgMesh,
      friendsHosting,
      bridge,
      onVaultUnlocked,
      renderAll
    };
  }

  openPanel(initialPanel);
  if (incomingFragment) {
    void handleIncomingFragment(incomingFragment);
  }

  return {
    openPanel,
    handleIncomingFragment,
    dispose() {
      offTheme?.();
      bridge.dispose();
      wgMesh.destroy();
      vault.lockVault();
      containers.clear();
      host.onDisposed?.();
    }
  };
}
