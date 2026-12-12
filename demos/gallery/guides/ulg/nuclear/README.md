# ULG Nuclear Infrastructure

## Overview

ULG Nuclear Infrastructure unifies five first-principles WebGPU nuclear and high-energy physics facilities inside one interactive workstation: a Tokamak fusion reactor, a 3D helical Stellarator, a circular particle accelerator and collider, a Chernobyl-style RBMK-1000 fission reactor with a unified IAPWS-97 finite-volume steam cycle, and a Thorium Molten Salt Reactor (LFTR/MSR).

Explore presets such as ITER `Q=10` burning D–T plasma, compact high-field SPARC (`12.2 T`), 3D stellarator flux surfaces, relativistic beam bunches, positive void-coefficient RBMK dynamics, and circulating FLiBe molten salt thermal feedback—automatically scaled to your GPU via PeerCompute capability probing.

## Facility architecture

```mermaid
flowchart LR
  UI["Nuclear Workstation UI and Shareable URL Presets"]
  FUS["Plasma Solvers (Grad-Shafranov Tokamak and 3D Stellarator)"]
  ACC["Circular Collider (Relativistic Bunch Guiding and Collisions)"]
  FIS["Fission Solvers (RBMK-1000 IAPWS-97 Steam and Thorium FLiBe MSR)"]
  MAT["Machine Material Closure Bank and Bosch-Hale Reactivity"]
  GFX["WebGPU Cutaway Renderer and Dark / Paper Light Themes"]

  UI --> FUS --> GFX
  UI --> ACC --> GFX
  UI --> FIS --> GFX
  MAT --> FUS
  MAT --> FIS
```

## Five simulated facilities

- **Tokamak Fusion Reactor:** Evaluates Grad–Shafranov magnetic flux surfaces, Bosch–Hale D–T / D–He3 / p–B11 reactivity, 3.5 MeV alpha self-heating, and lithium-6 tritium breeding (`ITER`, `SPARC`).
- **3D Helical Stellarator:** Traces plasma trajectories inside non-axisymmetric 3D twisted modular coil fields without net toroidal plasma current.
- **Circular Particle Collider:** Steers high-energy ion and proton bunches with RF acceleration, synchrotron focusing, and collision telemetry.
- **RBMK-1000 & Thorium MSR:** Contrasts graphite-moderated boiling-water steam-void reactivity feedback against negative-temperature-coefficient circulating FLiBe molten thorium salt chemistry.

## Links

- **Launch ULG Nuclear Infrastructure:** [https://tsotchke-corporation.github.io/ulg/nuclear-infrastructure.html](https://tsotchke-corporation.github.io/ulg/nuclear-infrastructure.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
