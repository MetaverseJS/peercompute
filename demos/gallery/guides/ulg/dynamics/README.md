# ULG Material Dynamics

## Overview

ULG Material Dynamics couples a tactile multi-shape rigid-body toychest with ULG's Gate 1–2 periodic-table materials, localized Weakly-Compressible SPH melting and boiling, symmetric Archimedes buoyancy, brittle fracture, and live GPU chemical reactions. Drop 512 to 3,200 boxes, spheres, cylinders, Tetris composites, or voxelized engineering meshes made of ice, lithium, sodium, cesium, silica glass, salt, tin, copper, gold, iron, or tungsten into a heated water bath under a cold condenser ceiling.

Light alkali metals and ice float while dense metals sink, brittle glass and halite shatter into tumbling PBR shards on impact, alkali blocks ignite exothermically in water to release rising hydrogen plumes, and steam condenses on the freezing ceiling to rain back down.

## Solver pipeline

```mermaid
flowchart LR
  BANK["Gate 1-2 Material Bank (96-Byte GPU LUT + Arrhenius Table)"]
  HASH["2-Level Blelloch CSR Spatial Hash (<= 131,072 Cells)"]
  RIGID["DLM 5-Stage Symplectic SE(3) Rigid Composites + PPF Contacts"]
  SPH["Dormant-When-Idle WCSPH Melt, Buoyancy, Steam and Condensation"]
  FRAC["Rice-Thomson / Pugh (K/G) Brittle Fracture + GPU Chemistry"]
  PBR["GGX Complex-(n,k) PBR, Blackbody Glow and Smooth Snell Fluid"]

  BANK --> HASH --> RIGID --> PBR
  HASH --> SPH --> PBR
  BANK --> FRAC --> RIGID
```

## What to try

- **Toychest Mix & Alkali-Water Presets:** Compare buoyant floaters (`Li`, `K`, `Na`, `H2O` ice) against dense metals (`Fe`, `Cu`, `Au`) in the 24-layer reactive water bath stirred by a 960 K oscillating sphere.
- **Engineering Shapes & Custom Materials:** Load gears, crucibles, beams, trays, or OBJ meshes voxelized into rigid particle bodies and test articulated joints or PPF contact solver modes.
- **URL State & Studio Bridge:** Every parameter serializes into the URL for direct sharing, and scenarios can escalate straight into [ULG Continuum Studio](../studio/README.md).

## Links

- **Launch ULG Material Dynamics:** [https://tsotchke-corporation.github.io/ulg/dynamics.html](https://tsotchke-corporation.github.io/ulg/dynamics.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
