# ULG SNCF 242 A 1 Steam

## Overview

ULG SNCF 242 A 1 Steam puts you at the controls of André Chapelon's legendary 1946 three-cylinder compound French express steam locomotive, simulated live on WebGPU from firebox combustion to rail adhesion. Manage the mechanical coal stoker, damper draft, copper firebox heat transfer, 20 bar boiler pressure, 400 °C Houlet superheater, independent high-pressure and low-pressure Walschaerts valve cut-offs, feedwater injector, brakes, and rail sanding.

Inspect the live 3D boiler and firebox cutaway while running historic trials—from the 130 km/h Paris–Lyon Rapide and the 5,500 ihp Blaisy-Bas 8‰ mountain climb to a cold depot fire-up or wet-rail wheel-slip sprint with flying sparks.

## Thermodynamic loop

```mermaid
flowchart LR
  FIRE["Coal Stoker, Grate O2 Draft and Copper Firebox Combustion"]
  BOIL["20 Bar Boiler Water Level, Saturation and 400 C Houlet Superheater"]
  CYL["3-Cylinder Compound Expansion (HP and LP Walschaerts Cut-Offs)"]
  EXH["Kylchap Triple Blastpipe Exhaust Feedback to Firebox Draft"]
  RAIL["1.95 m Driving Wheels, Rail Adhesion, Sanding and Consist Dynamics"]
  VIEW["Interactive 3D Cutaway WebGPU Renderer and Cab Telemetry"]

  FIRE --> BOIL --> CYL --> RAIL --> VIEW
  CYL --> EXH --> FIRE
```

## Scenarios to try

- **Paris–Lyon Rapide (130 km/h · 650 t):** Cruise cleanly with balanced 42% HP / 52% LP cut-offs and steady boiler pressure.
- **Blaisy-Bas 8‰ Climb (1,000 t · 5,500 ihp):** Push the mechanical stoker and Kylchap blastpipe draft hard to haul a heavy express consist uphill.
- **Depot Cold Fire-Up & Wet-Rail Slip:** Raise steam from 5.5 bar at standstill using the starting valve, or experience adhesive wheel slip (`μ = 0.115`) on rainy rails until you apply sand or ease the regulator.

## Links

- **Launch ULG SNCF 242 A 1 Steam:** [https://tsotchke-corporation.github.io/ulg/locomotive.html](https://tsotchke-corporation.github.io/ulg/locomotive.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
