# ULG — Universal Law Graph

## Overview

Universal Law Graph (ULG) is a first-principles, browser-native WebGPU multiscale physics suite spanning 40 orders of magnitude from femtometer atomic nuclei (`10^-15 m`) to the 93-billion-light-year cosmic web (`10^+25 m`). Instead of hardcoding material presets or scripted animations, ULG activates macroscopic behavior directly from shared quantum, thermodynamic, electromagnetic, and gravitational closures compiled into fail-closed GPU Polytope Atlases and executed alongside PeerCompute, Eshkol, and Moonlab.

Launch the live [ULG demo overview](https://tsotchke-corporation.github.io/ulg/) directly from this preview page, inspect the full source code and scientific benchmarks on [GitHub (Tsotchke-Corporation/ulg)](https://github.com/Tsotchke-Corporation/ulg), or jump straight into any of the eleven individual ULG labs listed below in PeerCompute.

## Ecosystem architecture

```mermaid
flowchart TD
  ULG["ULG WebGPU Runtime (10^-15 m to 10^+25 m)"]
  SS["Schroeder Spatial Hierarchy and MLS-MPM / WCSPH"]
  ATLAS["Fail-Closed Gate 1-2 Polytope Atlases (WGSL)"]
  PEER["PeerCompute Core (GPUHub, Leases, WebRTC Mesh)"]
  ESHKOL["Eshkol Compiler (Exact AD and Law-IR to WGSL)"]
  MOONLAB["Moonlab Worker (Quantum State and VQE Probes)"]
  LABS["11 Live WebGPU Labs and ExoWebTUI Desktop"]

  ULG --> SS
  ULG --> ATLAS
  ATLAS -->|Tier-3 closure escalation| ESHKOL
  ATLAS -->|Quantum reference probes| MOONLAB
  SS -->|Tile leases and capability scaling| PEER
  SS --> LABS
  ATLAS --> LABS
```

## Suite highlights

- **Zero Per-Material Hardcoding:** Gold is yellow and mercury is liquid because 4-component Dirac–Kohn–Sham electronic structure sets complex `(n, k)` optics and bonding; ice floats on liquid water through Gate 2 density and symmetric Archimedes buoyancy; and alkali metals ignite in water via stoichiometric exothermic reaction discovery.
- **Cross-Lab Causal Backfeed:** Sample a molecule or alien specimen in [ULG Universes](../universes/README.md) and pass it straight into [ULG Material Physics Lab](../elements-lab/README.md), [ULG Material Dynamics](../dynamics/README.md), or [ULG Emergent Biology Lab](../life-lab/README.md) with matching planetary gravity, temperature, and composition.
- **Exact Conservation & Honest Tiers:** Hot simulation state remains resident on the GPU using exact 9-limb `2^-149` binary-dyadic mass and energy ledgers, with explicit scientific accuracy tiers and offline advisory benchmarks.

## Links

- **Live ULG Demo Overview:** [https://tsotchke-corporation.github.io/ulg/](https://tsotchke-corporation.github.io/ulg/)
- **Source Repository on GitHub:** [https://github.com/Tsotchke-Corporation/ulg](https://github.com/Tsotchke-Corporation/ulg)
- **Multi-Window Workstation:** [ULG ExoWebTUI Desktop](../desktop/README.md)
