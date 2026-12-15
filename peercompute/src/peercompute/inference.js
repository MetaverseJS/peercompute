/**
 * @fileoverview PeerCompute Inference - Optional model & peer inference entrypoint
 *
 * Importing this entrypoint automatically registers the optional inference
 * factories (`ComputeManager.createModelInferenceService`,
 * `NetworkManager.createPeerInferenceService`, built-in `peercompute:*-inference`
 * task loaders, and the inference-enabled compute worker) without forcing
 * `peercompute/core` consumers to bundle ONNX/Transformers/Wllama assets.
 */

import './inference/registerInference.js';

export { registerInferenceRuntime } from './inference/registerInference.js';
export { registerInferenceTaskModules } from './inference/registerTaskModules.js';
export { ModelInferenceService } from './inference/ModelInferenceService.js';
export { PeerInferenceService } from './networkManager/inference/PeerInferenceService.js';
export {
  MODEL_COMPOSITION_SCHEMA,
  MODEL_COMPOSITION_LIMITS,
  modelManifestCid,
  createModelComposition,
  splitModelComposition
} from './inference/modelComposition.js';
export {
  GENERATED_MESH_LIMITS,
  encodeGeneratedMesh,
  normalizeGeneratedMeshDescriptor,
  validateGeneratedMesh,
  retainGeneratedMesh,
  readGeneratedMesh
} from './inference/GeneratedMeshArtifact.js';
export { ArtifactStore, ARTIFACT_IMPORT_PROFILE, ARTIFACT_MANIFEST_SCHEMA } from './artifacts/ArtifactStore.js';
export { MODEL_ARTIFACT_CATALOG, modelArtifactFileUrl } from './artifacts/modelArtifactCatalog.js';
export { GGUF_MODEL_CATALOG, ggufModelFileUrl } from './artifacts/ggufModelCatalog.js';
export { MESH_MODEL_CATALOG, meshModelFileUrl } from './artifacts/meshModelCatalog.js';
export { SF3D_MODEL_CATALOG } from './artifacts/sf3dModelCatalog.js';
export { AgentRecordStore } from './agents/AgentRecordStore.js';
export { AgentRuntime } from './agents/AgentRuntime.js';
export {
  RESIDENT_AVATAR_SCHEMA,
  normalizeResidentAvatar,
  normalizeResidentAvatarProvenance,
  residentAvatarFromManifest,
  sameResidentAvatar
} from './agents/ResidentAvatar.js';
export { WorldKnowledgeStore } from './agents/WorldKnowledgeStore.js';
export { ResidentDiagnosticsStore } from './agents/ResidentDiagnosticsStore.js';
export { RESIDENT_DIAGNOSTICS_LIMITS } from './agents/ResidentDiagnosticsContracts.js';
export {
  normalizeWorldKnowledgeRecord,
  worldKnowledgeStatus,
  WORLD_KNOWLEDGE_LIMITS
} from './agents/WorldKnowledgeContracts.js';
export * from './modelEvidence/index.js';
export {
  DEFAULT_CA_POLICY_WEIGHTS,
  DEFAULT_MOTHRA_POLICY,
  MOTHRA_BLOCK_BITS,
  admitTile,
  caEdgeConductance,
  caMigrationPotential,
  caShouldMigrate,
  createMothraPolicyEngine,
  decodeMothraBlockMask,
  maxExpertsForPeer,
  scoreExpertEviction,
  selectBestPeer,
  sixGateCertCheck,
  upgradePromotionCheck
} from './inference/mothraPolicy.js';
export {
  DEFAULT_ASSIGNMENT_TTL_MS,
  DEFAULT_DENIED_MODEL_FAMILIES,
  DEFAULT_HEARTBEAT_TIMEOUT_MS,
  DILOCO_ROUND_RECEIPT_SCHEMA,
  MOTHRA_TENSORCORE_POOL_SCHEMA,
  MothraTensorCorePool,
  PEER_ASSIGNMENT_SCHEMA,
  ROUTING_HINT_SCHEMA,
  TC_DILOCO_BROWSER_QUORUM_FLOOR,
  TC_DILOCO_COMPRESS,
  TC_DILOCO_MAX_TOLERANT_RANKS,
  TC_DILOCO_OUTER_OPTIMIZER,
  WGSL_DILOCO_OUTER_NESTEROV,
  WGSL_INT4_EXPERT_GEMV,
  compressDeltaSignSGD,
  decompressDeltaSignSGD
} from './inference/mothraTensorCorePool.js';
export {
  MOTHRA_PACKET_ACTIVATION,
  MOTHRA_PACKET_CA_HEARTBEAT,
  MOTHRA_PACKET_DILOCO_DELTA,
  MOTHRA_PACKET_SIGNED_ENVELOPE,
  MOTHRA_PACKET_TOPLOC_PROOF,
  MOTHRA_WIRE_MAGIC,
  WGSL_LORA_INNER_STEP_FWD_BWD,
  buildMothraResidentLaneContract,
  createMothraThroughputScorers,
  decodeDiLoCoDeltaPacket,
  decodeMothraWirePacket,
  decodeSignedMothraEnvelope,
  encodeDiLoCoDeltaPacket,
  encodeMothraWirePacket,
  encodeSignedMothraEnvelope,
  runLoRAInnerStepReference
} from './inference/mothraPeerBridge.js';
export {
  CA_HEARTBEAT_BYTES,
  CA_HEARTBEAT_MAGIC,
  CA_LINK_TIER,
  DEFAULT_CA_PARAMS,
  MothraCellularAutomataEngine,
  StreamingDilocoCoordinator,
  TOPLOC_PRIME,
  VivaldiCoordinate,
  caEdgeConductanceRef,
  caMigrationPotentialRef,
  caShouldMigrateRef,
  computeSosEffectivePressure,
  computeToplocProof,
  coordinateWiseTrimmedMean,
  decodeCAHeartbeat,
  encodeCAHeartbeat,
  rankNeighborsTMan,
  selectWorkStealVictim,
  sinkhornOptimalTransportPlacement,
  verifyToplocProof
} from './inference/mothraCellularAutomata.js';
export {
  WGSL_INT4_GEMV_2D,
  MothraWebGpuLayerShard,
  applyNeoXRoPEInPlace,
  applyPerHeadRmsNormInPlace,
  rmsNormF32
} from './inference/mothraWebGpuTransformer.js';
export {
  WG_CARRIER_MODE,
  WebTransportWireGuardBridge
} from './inference/mothraWebTransportWg.js';
export {
  InMemoryEncryptedPeerMesh,
  MOTHRA_DILOCO_PROTOCOL,
  MothraPeerRuntime,
  ReplayNonceGuard,
  WebGPUMothraExecutor,
  createLibp2pMothraTransport,
  generatePeerSigningKeyPair,
  signWirePacketEd25519,
  verifyWirePacketEd25519
} from './inference/mothraPeerRuntime.js';
export {
  EXTERNAL_ADAPTER_ADMISSION_SCHEMA,
  createMothraTileAdmitter,
  registerExternalEshkolAdapter,
  registerExternalMoonlabAdapter
} from './inference/externalTaskAdapters.js';
