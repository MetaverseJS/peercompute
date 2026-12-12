# ULG Continuum Studio (MLS-MPM)

## Overview

ULG Continuum Studio is a 3D WebGPU Schroeder Spatial MLS-MPM and APIC workbench for high-accuracy fluids, coherent solids, phase transitions, chemical reactions, and radioluminescent isotope decay. Stage any combination of the 118 elements and Gate 2 compounds inside a thermal chamber with heated or cooled walls and observe Iron–Ice Quench, Sodium in Water, Cesium + Fluorine, closed Water Cycle condensation, Liquid Mercury, or Cobalt-60 Cherenkov glow rendered through smooth 3D marching-cubes isosurfaces with underwater Snell refraction.

Hot simulation state runs inside a decoupled worker-owned `OffscreenCanvas` WebGPU engine with exact 9-limb `2^-149` binary-dyadic conservation ledgers and live declarative Law-IR compilation.

## Architecture

```mermaid
flowchart LR
  STAGE["Chamber Stager (118 Elements, Compounds, Thermal Walls)"]
  SS["Schroeder Spatial Epoch (Single-Pass CSR and 1-to-8 Dynamic LOD)"]
  SOLVER["MLS-MPM / APIC + Unified Solids + IMEX Thermal PCG"]
  ATLAS["Inline WGSL Gate 2 Polytope Atlas and 2^-149 Ledgers"]
  LAW["Law-IR / Eshkol Live Law Compiler"]
  RENDER["Worker OffscreenCanvas (Marching Cubes, Snell Refraction, Plumes)"]

  STAGE --> SS --> SOLVER --> RENDER
  ATLAS --> SOLVER
  LAW --> SOLVER
```

## Key capabilities

- **Schroeder Spatial Dynamic LOD:** One immutable GPU spatial epoch serves mechanics, exact-near contact, aggregate multipole, solid proxy, and render views with linear-time `O(A)` phase-slot refinement and coarsening.
- **Exact Binary-Dyadic Conservation:** Carrier mass and `Σ(U - S)` internal energy are tracked in exact 9-limb `2^-149` integer ledgers across melting, vaporization, reactions, boundary fluxes, and cross-level reflux.
- **Live Law-IR & Scenario Presets:** Switch between curated multi-material presets or edit custom bodies, temperatures, isotope decay chains, and Eshkol live laws directly from the studio panel.

## Links

- **Launch ULG Continuum Studio:** [https://tsotchke-corporation.github.io/ulg/index.html?studio=1](https://tsotchke-corporation.github.io/ulg/index.html?studio=1)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
