# ULG Material Physics Lab

## Overview

ULG Material Physics Lab is an interactive first-principles periodic table and compound derivation engine covering every element (`Z = 1..118`) and isotope `(Z, A)` across six live WebGPU quantum-to-continuum simulations. Select any element, enter any chemical formula such as `H2O`, `SiO2`, `NaCl`, or `Fe2O3`, or mix reactants like `Na + H2O` in the Chemistry Combiner to run full six-tab Recursive Compound Backfeed without pre-baked lookup cheats.

Toggle relativistic 4-component Dirac–Kohn–Sham physics on Gold (`Z = 79`) to watch its optical reflectance shift from gleaming gold to silver when relativity is turned off, inspect 500K-point 3D electron orbital clouds, probe 2D Maxwell FDTD optical cavities, heat vibrating MD crystal lattices, solve RHF/CI-NEB reaction barriers, and explore automated 4-phase pressure–temperature Polytope Atlases.

## Six-tab quantum-to-continuum pipeline

```mermaid
flowchart TD
  INPUT["IUPAC Periodic Table (Z = 1..118) or Formula / Combiner (?formula=)"]
  NUC["1. Nuclear (10^-15 m): Binding Energy, Bateman Chains, Visscher TDSE"]
  QM["2. Relativistic QM (10^-10 m): 4-Component Dirac-KS + QED Orbital Clouds"]
  OPT["3. Solids and Optics (10^-9 m): Bulk DFT+U/mBJ and 2D Maxwell-ADE FDTD"]
  MD["4. WebGPU MD (10^-8 m): Velocity-Verlet Lattice, g(r) and Phonon VDOS"]
  CHEM["5. Molecules and Reactions: GPU RHF, Climbing-Image NEB and IR Modes"]
  ATLAS["6. 4-Phase Convex Polytope Atlas (A x <= b) and OPFS/IDB Cache"]

  INPUT --> NUC --> QM --> OPT --> MD --> CHEM --> ATLAS
```

## Highlights

- **Zero CPU Position Readbacks:** Every simulation runs directly on WebGPU via `periodicTableEngineWebGpu`, `radialKohnShamWebGpu`, `photonShellOpticsWebGpu`, `molecularHartreeFockWebGpu`, and `polytopeAtlasBuilder`.
- **Recursive Compound Backfeed:** Accepts `?formula=...`, `?el=...`, or `?z=...&a=...` URL parameters directly from [ULG Universes](../universes/README.md) and automatically derives all six tabs for the discovered compound.
- **Persistent Polytope Caching:** Compiles fail-closed `(T, P)` phase coexistence polytopes with GPU Chebyshev fits and persists them to OPFS/IndexedDB.

## Links

- **Launch ULG Material Physics Lab:** [https://tsotchke-corporation.github.io/ulg/elements-lab.html](https://tsotchke-corporation.github.io/ulg/elements-lab.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
