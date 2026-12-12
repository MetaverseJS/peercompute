# ULG 3D Material Workshop

## Overview

ULG 3D Material Workshop is an emergent 3D CAD and multiphysics machine builder where mechanisms arise strictly from pure Gate 1–2 material primitives with zero role tags and zero abstract joint constraints. Place shafts, gears, bearings, coils, fuel rods, boilers, and structural frames with real isotopic compositions, then run coupled GPU contact mechanics, Maxwell and galvanic electromagnetism, two-group neutronics, IAPWS-97 steam thermodynamics, and Arrhenius combustion.

Completed assemblies can be saved as reusable JSON templates and compiled through the WebGPU Eshkol closure distiller to inspect emergent machine laws directly inside the Live Law panel.

## Architecture

```mermaid
flowchart TD
  CAD["3D Primitive Editor and Ray-Picked Axis Gizmo"]
  COMP["Workshop Assembly Compiler and Weld-Group Partitioner"]
  MAT["Gate 1-2 Material and Isotope Resolver"]
  MULTI["GPU Multiphysics (PPF Contact, Maxwell EM, 2-Group Neutronics, Steam)"]
  DISTILL["Eshkol Closure Distiller and Live Law Panel"]
  VIEW["Direct WebGPU Workshop Renderer (Dark and Paper Light)"]

  CAD --> COMP --> MULTI --> VIEW
  MAT --> COMP
  MULTI --> DISTILL
```

## Key capabilities

- **Emergent Mechanisms Only:** Tube bearings, meshing gears, induction coils, and pressurized chambers work solely from their geometry and physical material properties rather than scripted joint metadata.
- **Coupled Multiphysics Domains:** One GPU session steps PPF rigid/frictional contact alongside electromagnetic induction, thermal conduction, combustion, steam phase expansion, and neutron flux.
- **Templates & Eshkol Distillation:** Save and drop sub-assemblies into larger machines, inspect physical weld groups, and distill closure behavior through `workshopEshkolDistiller.js`.

## Links

- **Launch ULG 3D Material Workshop:** [https://tsotchke-corporation.github.io/ulg/workshop.html](https://tsotchke-corporation.github.io/ulg/workshop.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
