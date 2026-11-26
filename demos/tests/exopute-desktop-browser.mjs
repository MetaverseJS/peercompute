import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { ensureDevHttpsCert } from '../../scripts/https.mjs';
import { createPagesServer } from './pages-runtime.mjs';

test('eXoPute ExoWebTUI Desktop live 2-browser E2E: encrypted vault/VFS reload, Rust WASM WireGuard GUID invite + E2EE chat, friends & CubeChat-style co-hosting', async (t) => {
  const server = await createPagesServer({
    docsRoot: fileURLToPath(new URL('../../docs/', import.meta.url)),
    ...ensureDevHttpsCert()
  });
  t.after(() => server.close());

  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  t.after(() => browser.close());

  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
  const errors = [];

  const pageA = await context.newPage();
  pageA.on('pageerror', (e) => errors.push(`A: ${e.message}`));
  await pageA.goto(`${server.baseUrl}#exopute:vault`, { waitUntil: 'domcontentloaded' });
  await pageA.waitForFunction(() => Boolean(window.__exopute), { timeout: 20000 });

  // 1. Verify hash was scrubbed cleanly on boot
  assert.equal(await pageA.evaluate(() => location.hash), '');

  // 2. Create encrypted identity vault + encrypted folders/files on Tab A
  const setupA = await pageA.evaluate(async () => {
    const exo = window.__exopute;
    const created = await exo.vault.createVault({ username: 'bigdog', password: 'pw-alpha-1' });
    await exo.onVaultUnlocked();
    await exo.vfs.mkdir('/notes');
    await exo.vfs.writeFile('/notes/manifesto.md', 'Slime mold optimal compute topology!');

    // Change username & rotate password -> verify root identity & WG key unchanged
    const rootBefore = exo.vault.getPublicState().identityPubKey;
    const wgBefore = exo.vault.getPublicState().deviceWGPubKeyHex;
    exo.vault.changeUsername('bigdog-live');
    await exo.vault.changePassword({ currentPassword: 'pw-alpha-1', newPassword: 'pw-alpha-2' });
    const rootAfter = exo.vault.getPublicState().identityPubKey;
    const wgAfter = exo.vault.getPublicState().deviceWGPubKeyHex;

    // Verify raw localStorage does NOT contain plaintext note
    const rawValues = Object.values(localStorage).join('\n');
    const leaked = rawValues.includes('Slime mold optimal compute topology');

    return {
      seedPhrase: created.seedPhrase,
      rootBefore,
      rootAfter,
      wgBefore,
      wgAfter,
      leaked,
      username: exo.vault.getPublicState().username
    };
  });

  assert.equal(setupA.rootBefore, setupA.rootAfter);
  assert.equal(setupA.wgBefore, setupA.wgAfter);
  assert.equal(setupA.username, 'bigdog-live');
  assert.equal(setupA.leaked, false, 'Plaintext VFS content must never appear in raw localStorage');

  // 3. Reload Tab A -> unlock with rotated password -> encrypted VFS survives reload!
  await pageA.goto(`${server.baseUrl}#exopute:network`, { waitUntil: 'domcontentloaded' });
  await pageA.waitForFunction(() => Boolean(window.__exopute), { timeout: 20000 });

  const afterReloadA = await pageA.evaluate(async () => {
    const exo = window.__exopute;
    await exo.vault.unlockVault({ password: 'pw-alpha-2' });
    await exo.onVaultUnlocked();
    const text = await exo.vfs.readTextFile('/notes/manifesto.md');

    // Create browser-born WASM WireGuard network & mint single-use GUID invite link
    const net = await exo.wgMesh.createNetwork({ name: 'exopute-lab' });
    const invite = await exo.wgMesh.mintInviteLink({
      networkId: net.networkId,
      label: 'Alice',
      mode: 'presigned',
      originUrl: location.origin + location.pathname
    });
    const friendLink = exo.friendsHosting.mintFriendLink({ originUrl: location.origin + location.pathname });

    // Publish a CubeChat-style friends-only package from Tab A
    const pkg = await exo.friendsHosting.publishPackage({
      title: 'CubeChat Mech v1',
      visibility: 'friends',
      allowCoHosting: true,
      files: [{ path: 'mech.txt', content: 'verified-3d-asset-bytes', mediaType: 'text/plain' }]
    });

    return {
      text,
      networkId: net.networkId,
      inviteLink: invite.link,
      friendLink: friendLink.link,
      founderPub: exo.vault.getPublicState().identityPubKey,
      founderWGPub: exo.vault.getPublicState().deviceWGPubKeyHex,
      pkgCid: pkg.artifactCid
    };
  });

  assert.equal(afterReloadA.text, 'Slime mold optimal compute topology!');
  assert.ok(afterReloadA.inviteLink.includes('#wg-invite=v1.'));

  // 4. Open Tab B directly on the `#wg-invite=v1.` GUID link in an isolated storage partition
  //    Wait: BroadcastChannel works across tabs in the SAME context, so give Tab B its own storage key prefix!
  const pageB = await context.newPage();
  pageB.on('pageerror', (e) => errors.push(`B: ${e.message}`));
  await pageB.addInitScript(() => {
    // Isolate Tab B's localStorage namespace inside the same browser context so BroadcastChannel bridges live!
    const mem = new Map();
    const isolated = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(String(k), String(v)); },
      removeItem: (k) => { mem.delete(String(k)); },
      clear: () => mem.clear(),
      key: (i) => [...mem.keys()][i] ?? null,
      get length() { return mem.size; }
    };
    Object.defineProperty(window, 'localStorage', { value: isolated, configurable: true });
  });

  await pageB.goto(afterReloadA.inviteLink, { waitUntil: 'domcontentloaded' });
  await pageB.waitForFunction(() => Boolean(window.__exopute), { timeout: 20000 });
  assert.equal(await pageB.evaluate(() => location.hash), '', 'Secret invite fragment must be scrubbed from URL');

  // Unlock/create Tab B identity -> auto-redeems pending #wg-invite=v1. -> live Rust WASM WireGuard handshake across tabs!
  await pageB.evaluate(async ({ founderWGPub, friendLink, founderPub }) => {
    const exo = window.__exopute;
    await exo.vault.createVault({ username: 'alice', password: 'pw-alice-1' });
    await exo.onVaultUnlocked();
    // Accept friend link from Tab A (broadcasts mutual bond to Tab A over BroadcastChannel!)
    await exo.handleIncomingFragment(friendLink);
    // Grant Tab A 10 MB co-host quota
    await exo.friendsHosting.setFriendCoHostQuota(founderPub, { maxBytes: 10 * 1024 * 1024 });
    // Wait briefly for Tab A to admit Tab B's single-use GUID claim, then initiate real Rust WASM WG handshake!
    await new Promise((r) => setTimeout(r, 250));
    const netId = exo.wgMesh.listNetworks()[0].networkId;
    exo.wgMesh.initiatePeerHandshake(netId, founderWGPub);
  }, {
    founderWGPub: afterReloadA.founderWGPub,
    friendLink: afterReloadA.friendLink,
    founderPub: afterReloadA.founderPub
  });

  // Wait for REAL compiled Rust WASM WireGuard handshake to establish across Tab A <-> Tab B!
  await pageA.waitForFunction((netId) => {
    const net = window.__exopute?.wgMesh?.getNetworkSummary(netId);
    return Boolean(net && net.members.some((m) => !m.isSelf && m.established));
  }, afterReloadA.networkId, { timeout: 10000 });

  await pageB.waitForFunction((netId) => {
    const net = window.__exopute?.wgMesh?.getNetworkSummary(netId);
    return Boolean(net && net.members.some((m) => !m.isSelf && m.established));
  }, afterReloadA.networkId, { timeout: 10000 });

  // 5. Send E2EE Chat message inside real Rust WASM WireGuard Type 4 packet from Tab B -> Tab A!
  await pageB.evaluate((netId) => {
    window.__exopute.wgMesh.sendChatMessage(netId, '100.64.0.1', 'live from Chrome Tab B inside Rust WASM WireGuard!');
  }, afterReloadA.networkId);

  await pageA.waitForFunction((netId) => {
    const msgs = window.__exopute?.wgMesh?.chatLog?.get(netId) || [];
    return msgs.some((m) => m.text === 'live from Chrome Tab B inside Rust WASM WireGuard!');
  }, afterReloadA.networkId, { timeout: 5000 });

  // 6. Tab B queries Tab A's friends-only CubeChat-style hosted catalog & pins/co-hosts it!
  const coHostedResult = await pageB.evaluate(async (founderPub) => {
    const exo = window.__exopute;
    const cat = await exo.bridge.requestPeerCatalog(founderPub);
    const pinned = await exo.friendsHosting.coHostPackage(
      cat[0],
      (cid) => exo.bridge.requestPeerBlock(founderPub, cid)
    );
    return {
      catalogCount: cat.length,
      title: cat[0]?.title,
      proofSchema: pinned.providerProof.schema,
      coHostedBytes: pinned.bytes
    };
  }, afterReloadA.founderPub);

  assert.equal(coHostedResult.catalogCount, 1);
  assert.equal(coHostedResult.title, 'CubeChat Mech v1');
  assert.equal(coHostedResult.proofSchema, 'exopute.cohost-provider.v1');
  assert.ok(coHostedResult.coHostedBytes > 0);
  assert.deepEqual(errors, [], `Unexpected browser errors: ${errors.join('; ')}`);
});
