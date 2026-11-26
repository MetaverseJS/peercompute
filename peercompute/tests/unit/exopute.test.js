import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWireGuardWasm } from '../../../packages/exopute-wireguard-wasm/src/wireguardWasm.js';
import {
  KDF_PROFILES,
  IdentityVaultManager,
  EncryptedVfs,
  WireGuardMeshManager,
  FriendsAndHostingManager,
  buildNetworkTreeModel,
  createMemoryStorage,
  createChunkStore,
  generateSeedPhrase,
  validateSeedPhrase,
  verifyDeviceCert,
  verifyProfileRecord
} from '../../src/peercompute/exopute.js';

test('IdentityVault: seed checksum, Argon2id lock/unlock, changeable username/password, recovery & SAS 2-browser clone', async () => {
  const phrase = generateSeedPhrase(128);
  assert.equal(validateSeedPhrase(phrase).valid, true);
  // Corrupting a single word must fail checksum validation
  const words = phrase.split(' ');
  words[0] = words[0] === 'acorn' ? 'koala' : 'acorn';
  assert.equal(validateSeedPhrase(words.join(' ')).valid, false);

  const storageA = createMemoryStorage();
  const vaultA = new IdentityVaultManager({
    storage: storageA,
    kdfProfile: KDF_PROFILES.test,
    deviceName: 'laptop-ff'
  });

  const created = await vaultA.createVault({
    username: 'bigdog',
    password: 'initial-password-123',
    seedPhrase: phrase
  });
  const rootPub = created.state.identityPubKey;
  const originalWGPub = created.state.deviceWGPubKeyHex;
  assert.ok(rootPub.length > 20);
  assert.equal(verifyDeviceCert(vaultA.getSession().deviceCert), true);
  assert.equal(verifyProfileRecord(vaultA.getSession().profile), true);

  // Raw localStorage envelope must NOT contain plaintext seed or master key
  const rawStored = storageA.getItem('exopute.vault.v1');
  assert.ok(!rawStored.includes(phrase.split(' ')[0] + ' ' + phrase.split(' ')[1]));

  // Lock -> wrong password fails -> right password unlocks
  vaultA.lockVault();
  assert.equal(vaultA.isUnlocked(), false);
  await assert.rejects(() => vaultA.unlockVault({ password: 'wrong-password' }));
  await vaultA.unlockVault({ password: 'initial-password-123' });
  assert.equal(vaultA.getPublicState().identityPubKey, rootPub);

  // Change username -> revision increments, signature valid, root key unchanged!
  const updatedProfile = vaultA.changeUsername('bigdog-prime');
  assert.equal(updatedProfile.username, 'bigdog-prime');
  assert.equal(updatedProfile.revision, 2);
  assert.equal(verifyProfileRecord(updatedProfile), true);
  assert.equal(vaultA.getPublicState().identityPubKey, rootPub);

  // Change password -> old password fails, new password unlocks, root key & WG key UNCHANGED!
  await vaultA.changePassword({
    currentPassword: 'initial-password-123',
    newPassword: 'rotated-super-pass-456'
  });
  vaultA.lockVault();
  await assert.rejects(() => vaultA.unlockVault({ password: 'initial-password-123' }));
  await vaultA.unlockVault({ password: 'rotated-super-pass-456' });
  assert.equal(vaultA.getPublicState().identityPubKey, rootPub);
  assert.equal(vaultA.getPublicState().deviceWGPubKeyHex, originalWGPub);

  // Recover from seed phrase on a brand-new wiped browser -> SAME root identity, DISTINCT certified DeviceWGKey!
  const vaultRecovered = new IdentityVaultManager({
    storage: createMemoryStorage(),
    kdfProfile: KDF_PROFILES.test,
    deviceName: 'desktop-chrome'
  });
  await vaultRecovered.recoverFromSeedPhrase({
    seedPhrase: phrase,
    username: 'bigdog-recovered',
    newPassword: 'desktop-local-password'
  });
  assert.equal(vaultRecovered.getPublicState().identityPubKey, rootPub);
  assert.equal(vaultRecovered.getPublicState().selfSyncTopic, vaultA.getPublicState().selfSyncTopic);
  assert.notEqual(
    vaultRecovered.getPublicState().deviceWGPubKeyHex,
    originalWGPub,
    'Simultaneous browsers must get distinct certified DeviceWGKeys to prevent WG endpoint collisions'
  );
  assert.equal(verifyDeviceCert(vaultRecovered.getSession().deviceCert), true);

  // Live 2-Browser Device Cloning with matching 6-digit SAS verification
  const offer = vaultA.createDevicePairingOffer({ originUrl: 'https://exopute.net/' });
  assert.ok(offer.link.includes('#pair=v1.'));
  const accept = IdentityVaultManager.beginDevicePairingAccept(offer.link);
  const sealed = await vaultA.sealDeviceCloneBundle(offer, accept.targetEphPubB64, {
    extraState: { clonedNote: 'hello-browser-b' }
  });
  assert.equal(accept.sasCode, sealed.sasCode, 'Both browsers must display the identical 6-digit SAS code');
  assert.match(accept.sasCode, /^\d{3}-\d{3}$/);

  const vaultB = new IdentityVaultManager({
    storage: createMemoryStorage(),
    kdfProfile: KDF_PROFILES.test,
    deviceName: 'tablet-safari'
  });
  const cloned = await vaultB.completeDeviceClone(accept, sealed, { newPassword: 'tablet-pass-789' });
  assert.equal(cloned.state.identityPubKey, rootPub);
  assert.equal(cloned.extraState.clonedNote, 'hello-browser-b');
  assert.notEqual(cloned.state.deviceWGPubKeyHex, originalWGPub);
});

test('EncryptedVfs: encrypted folders/files, reload persistence, live 2-browser backup cloning, and conflict preservation', async () => {
  const phrase = generateSeedPhrase(128);
  const storageA = createMemoryStorage();
  const storageB = createMemoryStorage();

  const vaultA = new IdentityVaultManager({ storage: storageA, kdfProfile: KDF_PROFILES.test, deviceName: 'laptop' });
  const vaultB = new IdentityVaultManager({ storage: storageB, kdfProfile: KDF_PROFILES.test, deviceName: 'desktop' });
  await vaultA.createVault({ username: 'bigdog', password: 'pass-a', seedPhrase: phrase });
  await vaultB.createVault({ username: 'bigdog', password: 'pass-b', seedPhrase: phrase });

  const vfsA = new EncryptedVfs({
    vaultManager: vaultA,
    storage: storageA,
    chunkStore: createChunkStore({ storage: storageA, useIndexedDB: false })
  });
  await vfsA.open();
  await vfsA.mkdir('/projects/exopute');
  await vfsA.writeFile('/projects/exopute/notes.md', '# Top Secret ExoPute Notes\nSlime mold rules!');

  // Verify raw localStorage has ZERO plaintext leakage
  for (const key of storageA.keys()) {
    const val = storageA.getItem(key) || '';
    assert.ok(!val.includes('Top Secret ExoPute Notes'), `Plaintext leaked into storage key ${key}`);
  }
  assert.equal(await vfsA.readTextFile('/projects/exopute/notes.md'), '# Top Secret ExoPute Notes\nSlime mold rules!');

  // Reload persistence check on Browser A
  const vfsAReloaded = new EncryptedVfs({
    vaultManager: vaultA,
    storage: storageA,
    chunkStore: createChunkStore({ storage: storageA, useIndexedDB: false })
  });
  await vfsAReloaded.open();
  assert.equal(await vfsAReloaded.readTextFile('/projects/exopute/notes.md'), '# Top Secret ExoPute Notes\nSlime mold rules!');

  // Rename & folder listing
  await vfsAReloaded.rename('/projects/exopute/notes.md', '/projects/exopute/readme.md');
  assert.deepEqual(vfsAReloaded.readdir('/projects/exopute').map((e) => e.name), ['readme.md']);

  // Live Multi-Browser Self-Backup: Browser A -> Browser B
  const vfsB = new EncryptedVfs({
    vaultManager: vaultB,
    storage: storageB,
    chunkStore: createChunkStore({ storage: storageB, useIndexedDB: false })
  });
  await vfsB.open();

  const delta = await vfsAReloaded.exportSyncDelta(vfsB.getStateVector());
  const applied = await vfsB.applySyncDelta(delta);
  assert.ok(applied.missingCids.length >= 1);
  for (const cid of applied.missingCids) {
    const chunk = await vfsAReloaded.exportChunk(cid);
    await vfsB.importVerifiedChunk(cid, chunk);
  }
  assert.equal(await vfsB.readTextFile('/projects/exopute/readme.md'), '# Top Secret ExoPute Notes\nSlime mold rules!');

  // Concurrent offline edits on same file -> deterministic `.conflict-*` preservation (zero data loss!)
  await vfsAReloaded.writeFile('/projects/exopute/shared.txt', 'version from laptop');
  await vfsB.writeFile('/projects/exopute/shared.txt', 'version from desktop');
  const deltaConflict = await vfsAReloaded.exportSyncDelta(null);
  const res = await vfsB.applySyncDelta(deltaConflict);
  assert.equal(res.conflicts.length, 1, 'Expected conflict sibling preserving concurrent edit');
  for (const cid of res.missingCids) {
    await vfsB.importVerifiedChunk(cid, await vfsAReloaded.exportChunk(cid));
  }
  const files = vfsB.readdir('/projects/exopute').map((e) => e.name);
  assert.ok(files.some((n) => n.startsWith('shared.conflict-')));

  // Blind encrypted backup bundle for Supernode / Friend pinning contains zero plaintext
  const backup = await vfsB.exportBlindBackupBundle();
  assert.equal(backup.head.schema, 'exopute.backup.head.v1');
  assert.ok(!JSON.stringify(backup).includes('Slime mold rules'));
});

test('WireGuardMeshManager: browser-born WASM WG network, GUID invites (presigned & live), real WASM tunnel chat/files/media, revocation', async () => {
  const wgEngine = await loadWireGuardWasm();
  const storageFounder = createMemoryStorage();
  const storageAlice = createMemoryStorage();

  const vaultFounder = new IdentityVaultManager({ storage: storageFounder, kdfProfile: KDF_PROFILES.test, deviceName: 'founder-box' });
  const vaultAlice = new IdentityVaultManager({ storage: storageAlice, kdfProfile: KDF_PROFILES.test, deviceName: 'alice-box' });
  await vaultFounder.createVault({ username: 'bigdog', password: 'founder-pw' });
  await vaultAlice.createVault({ username: 'alice', password: 'alice-pw' });

  // Wire a virtual packet bus connecting the two browsers' WASM WireGuard interfaces directly
  const nodes = new Map();
  const routePacket = ({ networkId, fromWGPubHex, toWGPubHex, packet }) => {
    const dst = nodes.get(toWGPubHex);
    if (dst) dst.receiveUnderlayPacket(networkId, fromWGPubHex, packet);
  };

  const meshFounder = new WireGuardMeshManager({
    vaultManager: vaultFounder,
    wgEngine,
    storage: storageFounder,
    onUnderlaySend: routePacket
  });
  const meshAlice = new WireGuardMeshManager({
    vaultManager: vaultAlice,
    wgEngine,
    storage: storageAlice,
    onUnderlaySend: routePacket
  });
  nodes.set(vaultFounder.getPublicState().deviceWGPubKeyHex, meshFounder);
  nodes.set(vaultAlice.getPublicState().deviceWGPubKeyHex, meshAlice);

  try {
    const net = await meshFounder.createNetwork({ name: 'homelab-wg' });
    assert.equal(net.members[0].overlayIpv4, '100.64.0.1');

    // Mint per-individual single-use GUID invite link in URL fragment
    const invite = await meshFounder.mintInviteLink({
      networkId: net.networkId,
      label: 'Alice',
      mode: 'presigned',
      originUrl: 'https://exopute.net/'
    });
    assert.ok(invite.link.startsWith('https://exopute.net/#wg-invite=v1.'));
    assert.equal(invite.assignedIpv4, '100.64.0.2');

    // Alice redeems link & Founder admits single-use GUID
    const redeemed = await meshAlice.redeemInviteLink(invite.link);
    assert.equal(redeemed.mode, 'presigned');
    await meshFounder.admitMemberClaim(redeemed.memberClaim);

    // Reusing the same single-use GUID MUST fail closed!
    await assert.rejects(() => meshFounder.admitMemberClaim(redeemed.memberClaim), /already been consumed/);

    // Real Rust WASM WireGuard Noise_IKpsk2 handshake over the virtual underlay!
    meshAlice.initiatePeerHandshake(net.networkId, vaultFounder.getPublicState().deviceWGPubKeyHex);
    assert.equal(meshFounder.getNetworkSummary(net.networkId).members.find((m) => m.overlayIpv4 === '100.64.0.2').established, true);
    assert.equal(meshAlice.getNetworkSummary(net.networkId).members.find((m) => m.overlayIpv4 === '100.64.0.1').established, true);

    // E2EE Chat & SHA-256 verified File Drop over encrypted WireGuard Type 4 packets!
    meshAlice.sendChatMessage(net.networkId, '100.64.0.1', 'yo big dog from inside WASM WireGuard!');
    assert.equal(meshFounder.chatLog.get(net.networkId).at(-1).text, 'yo big dog from inside WASM WireGuard!');

    meshFounder.sendFileDrop(net.networkId, '100.64.0.2', {
      fileName: 'slime-mold.txt',
      bytes: new TextEncoder().encode('optimal compute topology payload')
    });
    const received = meshAlice.receivedFiles.get(net.networkId).at(-1);
    assert.equal(received.fileName, 'slime-mold.txt');
    assert.equal(new TextDecoder().decode(received.bytes), 'optimal compute topology payload');

    // WireGuard-authenticated WebRTC video/screenshare SDP DTLS fingerprint binding
    const sampleSdp = 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\na=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99\r\n';
    const mediaSig = meshFounder.createAuthenticatedMediaSignal({
      networkId: net.networkId,
      callKind: 'screenshare',
      sdpType: 'offer',
      sdp: sampleSdp
    });
    const verifiedMedia = meshAlice.verifyAuthenticatedMediaSignal(net.networkId, mediaSig);
    assert.equal(verifiedMedia.verified, true);
    assert.equal(verifiedMedia.callKind, 'screenshare');
    // Tampering with SDP DTLS fingerprint MUST fail closed!
    assert.throws(() => meshAlice.verifyAuthenticatedMediaSignal(net.networkId, {
      ...mediaSig,
      sdp: sampleSdp.replace('AA:BB', '99:99')
    }));

    // Persistence across reload
    const meshFounderReload = new WireGuardMeshManager({
      vaultManager: vaultFounder,
      wgEngine,
      storage: storageFounder
    });
    const reloadedNets = await meshFounderReload.loadPersistedNetworks();
    assert.equal(reloadedNets.length, 1);
    assert.equal(reloadedNets[0].members.length, 2);
    meshFounderReload.destroy();

    // Revoking Alice rotates rendezvous topic & evicts her from WASM WireGuard immediately!
    const oldTopic = meshFounder.getNetworkSummary(net.networkId).rendezvousTopic;
    const afterRevoke = await meshFounder.revokeMember(net.networkId, vaultAlice.getPublicState().identityPubKey);
    assert.equal(afterRevoke.epoch, 2);
    assert.notEqual(afterRevoke.rendezvousTopic, oldTopic);
    assert.throws(() => meshAlice.sendChatMessage(net.networkId, '100.64.0.1', 'revoked peer packet'));
  } finally {
    meshFounder.destroy();
    meshAlice.destroy();
  }
});

test('FriendsAndHosting: GUID friend bond, opaque pairwise presence, CubeChat-style manifest hosting, friend co-hosting & Proof-of-Storage', async () => {
  const vaultAlice = new IdentityVaultManager({ storage: createMemoryStorage(), kdfProfile: KDF_PROFILES.test });
  const vaultBob = new IdentityVaultManager({ storage: createMemoryStorage(), kdfProfile: KDF_PROFILES.test });
  const vaultCarol = new IdentityVaultManager({ storage: createMemoryStorage(), kdfProfile: KDF_PROFILES.test });
  const vaultStranger = new IdentityVaultManager({ storage: createMemoryStorage(), kdfProfile: KDF_PROFILES.test });

  await vaultAlice.createVault({ username: 'alice', password: 'pw-a' });
  await vaultBob.createVault({ username: 'bob', password: 'pw-b' });
  await vaultCarol.createVault({ username: 'carol', password: 'pw-c' });
  await vaultStranger.createVault({ username: 'stranger', password: 'pw-s' });

  const hostAlice = new FriendsAndHostingManager({ vaultManager: vaultAlice });
  const hostBob = new FriendsAndHostingManager({ vaultManager: vaultBob });
  const hostCarol = new FriendsAndHostingManager({ vaultManager: vaultCarol });

  // Mutual friend bonds: Alice <-> Bob, and Bob <-> Carol
  const linkA = hostAlice.mintFriendLink();
  const { friend: aOnBob, mutualBond: bondBA } = await hostBob.acceptFriendLink(linkA.link);
  const bOnAlice = await hostAlice.completeFriendBond(bondBA);
  assert.equal(aOnBob.pairTopic, bOnAlice.pairTopic, 'Both friends must derive the exact same opaque pairwise presence topic');
  assert.ok(aOnBob.pairTopic.startsWith('exopute.fp.v1.'));

  const linkB = hostBob.mintFriendLink();
  const { mutualBond: bondCB } = await hostCarol.acceptFriendLink(linkB.link);
  await hostBob.completeFriendBond(bondCB);

  // Alice publishes a friends-only 3D model + readme bundle (same ArtifactManifest v1 as CubeChat!)
  const glbBytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const pkgEntry = await hostAlice.publishPackage({
    title: 'CubeChat Low-Poly Mech',
    description: 'Verified GLB + notes shared to friends',
    tags: ['3d', 'cubechat'],
    visibility: 'friends',
    allowCoHosting: true,
    files: [
      { path: 'models/mech.glb', content: glbBytes, mediaType: 'model/gltf-binary' },
      { path: 'README.md', content: '# Mech Asset\nHosted via eXoPute', mediaType: 'text/markdown' }
    ]
  });

  // Stranger cannot see friends-only catalog or fetch blocks (fail closed!)
  const strangerPub = vaultStranger.getPublicState().identityPubKey;
  assert.equal(hostAlice.getCatalogForCaller({ callerPubKey: strangerPub }).length, 0);
  assert.throws(
    () => hostAlice.getScopedBlockForCaller(pkgEntry.artifactCid, { callerPubKey: strangerPub }),
    /not visible/
  );

  // Bob sees Alice's catalog; co-hosting fails closed until Bob grants Alice a quota!
  const bobPub = vaultBob.getPublicState().identityPubKey;
  const aliceCatForBob = hostAlice.getCatalogForCaller({ callerPubKey: bobPub });
  assert.equal(aliceCatForBob.length, 1);
  await assert.rejects(
    () => hostBob.coHostPackage(aliceCatForBob[0], (cid) => hostAlice.getScopedBlockForCaller(cid, { callerPubKey: bobPub })),
    /quota/
  );

  // Bob grants Alice 10 MB co-host quota -> pins & signs secondary provider proof!
  await hostBob.setFriendCoHostQuota(vaultAlice.getPublicState().identityPubKey, { maxBytes: 10 * 1024 * 1024 });
  const coHosted = await hostBob.coHostPackage(
    aliceCatForBob[0],
    (cid) => hostAlice.getScopedBlockForCaller(cid, { callerPubKey: bobPub })
  );
  assert.equal(coHosted.providerProof.schema, 'exopute.cohost-provider.v1');

  // NOW ALICE GOES OFFLINE! Carol fetches Alice's verified package from co-host Bob!
  const carolPub = vaultCarol.getPublicState().identityPubKey;
  const bobCatForCarol = hostBob.getCatalogForCaller({ callerPubKey: carolPub });
  assert.equal(bobCatForCarol.length, 1);
  assert.equal(bobCatForCarol[0].hostedBy, 'co-host');

  const downloadedByCarol = await FriendsAndHostingManager.fetchVerifiedPackage(
    bobCatForCarol[0],
    (cid) => hostBob.getScopedBlockForCaller(cid, { callerPubKey: carolPub })
  );
  assert.equal(downloadedByCarol.files.length, 2);
  assert.deepEqual(downloadedByCarol.files.find((f) => f.path === 'models/mech.glb').bytes, glbBytes);

  // Proof-of-Storage challenge verifies Bob still retains Alice's blocks!
  const glbCid = downloadedByCarol.files.find((f) => f.path === 'models/mech.glb').cid;
  const proofHex = hostBob.answerStorageProofChallenge({ nonce: 'chal-42', blockCid: glbCid });
  assert.equal(FriendsAndHostingManager.verifyStorageProof({ nonce: 'chal-42', blockBytes: glbBytes, proofHex }), true);
  assert.equal(FriendsAndHostingManager.verifyStorageProof({ nonce: 'chal-42', blockBytes: new Uint8Array([0]), proofHex }), false);

  // One-click unpin & purge immediately revokes block serving
  await hostBob.unpinAndPurge(pkgEntry.packageId);
  assert.throws(() => hostBob.getScopedBlockForCaller(glbCid, { callerPubKey: carolPub }));

  // ExoMux [Network] Tree Adapter projects Friends + Hosting with zero secret leakage
  hostBob.updateFriendPresence(vaultAlice.getPublicState().identityPubKey, { online: true, path: 'direct-webrtc', activity: 'in CubeChat', rttMs: 14 });
  const tree = buildNetworkTreeModel({
    friends: hostBob.listFriends(),
    networks: [],
    hosting: hostBob.getHostingSummary(),
    filter: 'alice'
  });
  assert.equal(tree[0].children.length, 1);
  assert.ok(tree[0].children[0].label.includes('● alice'));
  assert.ok(!JSON.stringify(tree).includes('privateKey'));
});
