# ULG Sodium-Water Reacting Lab

## Overview

ULG Sodium-Water Reacting Lab is a zero-readback, pure-WebGPU 3D reacting chemistry tank modeling the canonical exothermic alkali-water reaction `2 Na(s/l) + 2 H2O(l) -> 2 NaOH(s/aq) + H2(g)` (`DeltaH_rxn = -280,200 J/mol`, NIST-JANAF SRD 69). Between 10,000 and 262,000 instanced 3D spheres render straight from GPU storage buffers (`p_soa`) with analytic normals, Fresnel rim lighting, blackbody flare glow, and zero per-frame CPU particle readbacks.

Its centerpiece is a live **Eshkol (`.esk`) → WASM emitter → WGSL hot-swap editor**: edit the Arrhenius rate law, Tait water pressure equation of state, ideal hydrogen gas law, thermal diffusivity, or `H2` ignition flare rule in Lisp/Eshkol source and recompile live GPU shaders on the fly.

## Live compiler and GPU pipeline

```mermaid
flowchart LR
  ESK["Live Eshkol Source (.esk): Arrhenius, Tait EOS, Diffusivity, H2 Flare"]
  WASM["ulg_sodium_water_emitter.wasm (Browser Compiler to WGSL)"]
  COMP["sodiumWaterGpuEngine (f32 / sf64 Compute Pipelines on p_soa)"]
  REN["Zero-Readback Instanced 3D Sphere PBR + Blackbody Glow + Tank Grid"]

  ESK --> WASM --> COMP --> REN
```

## What to try

- **Live Law Hot-Swapping:** Modify `sw-arrhenius-rate`, `sw-water-tait-pressure`, or `sw-h2-flare-rate` in the `.esk` editor and re-emit WGSL directly into the running 3D tank without restarting the page.
- **Scale & Precision Probes:** Sweep particle counts up to 262K and compare `f32` versus emulated `sf64` physics shaders inside the `[0, 3]^3 m` wireframe glass vessel.
- **Pure WebGPU Architecture:** Zero Three.js and zero external CDNs—direct WebGPU compute and instanced rendering sharing one `GPUDevice`.

## Links

- **Launch ULG Sodium-Water Reacting Lab:** [https://tsotchke-corporation.github.io/ulg/ulg-apps/sodium-water-lab/sodium-water-lab.html](https://tsotchke-corporation.github.io/ulg/ulg-apps/sodium-water-lab/sodium-water-lab.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
