/**
 * @fileoverview Optional eXoPute entrypoint (`peercompute/exopute`).
 *
 * Strictly decoupled from `peercompute/core` so `peercompute/core` retains its
 * zero-WASM, minimal dependency boundary for ULG and non-inference demos.
 */

export * from './exopute/cryptoHelpers.js';
export * from './exopute/identityVault.js';
export * from './exopute/encryptedVfs.js';
export * from './exopute/wireguardMesh.js';
export * from './exopute/friendsAndHosting.js';
export * from './exopute/networkTreeAdapter.js';
