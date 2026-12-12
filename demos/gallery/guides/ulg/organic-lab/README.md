# ULG Organic Chemistry Lab

## Overview

ULG Organic Chemistry Lab renders organic molecules, stereoisomers, molecular orbitals, and reacting chemical networks live in direct WebGPU (`1 submit/frame`, zero Three.js). Inspect molecules in Ball-and-Stick, CPK van der Waals, or Licorice views, mirror structures across exact symmetry planes to compare `R/S` enantiomers such as L- and D-Alanine, visualize glowing 3D Hückel π-molecular orbital clouds, and click atoms to measure live bond lengths, angles, and dihedral torsions.

Enable reactive bond-order molecular dynamics to watch covalent bonds stretch, vibrate, cleave, and reform under QEq partial charges, or run live 3D spatial Belousov–Zhabotinsky chemical waves, Frank chiral symmetry breaking, and prebiotic RAF autocatalytic networks.

## Architecture

```mermaid
flowchart LR
  GRAPH["Node 17: organic-molecular-graph-hybridization@1 (Huckel pi-MO and QEq)"]
  MD["Node 18: reactive-bond-order-md@1 (Morse + LJ + QEq Langevin Dynamics)"]
  CAT["Node 19: acid-base-catalysis-kinetics@1 (pKa and Spatial Autocatalytic PDEs)"]
  PICK["GPU Entity Picker (Distances, Angles, Dihedrals and Mirror Inversion)"]
  REN["Direct WebGPU ChemBio Renderer (Ball-and-Stick, CPK vdW, Licorice)"]

  GRAPH --> REN
  MD --> REN
  CAT --> REN
  PICK --> GRAPH
  PICK --> REN
```

## What to try

- **Chirality & π-Orbital Inspection:** Toggle exact mirror inversion to test superimposability and overlay GPU-solved Hückel π-MO density lobes over conjugated rings.
- **Live Geometry Measurements:** Pick two, three, or four atoms directly on GPU to read exact Ångström distances, bond angles, and dihedral angles while reactive MD runs.
- **Spatial Reaction-Diffusion:** Switch into Belousov–Zhabotinsky spiral waves, Frank chiral amplification, or prebiotic autocatalytic RAF networks.

## Links

- **Launch ULG Organic Chemistry Lab:** [https://tsotchke-corporation.github.io/ulg/organic-lab.html](https://tsotchke-corporation.github.io/ulg/organic-lab.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
