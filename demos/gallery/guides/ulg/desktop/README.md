# ULG ExoWebTUI Desktop

## Overview

ULG ExoWebTUI Desktop hosts the live Universal Law Graph WebGPU simulations inside one multi-window retro scientific workstation. Rather than juggling separate browser tabs, you can drag, resize, tile, minimize, and maximize live physics labs side by side while switching between Section 9, Paper Light, Amber, and Matrix themes, animated cell-canvas wallpapers, and a five-pass CRT, VHS, phosphor, scanline, and magnetic degauss shader stack.

Cross-lab handoffs stay inside the same workspace: sampling a planet or abducting a creature in Universes opens Material Physics Lab, Material Dynamics, or Emergent Biology Lab in a sibling window over `postMessage` without reloading existing sessions.

## Architecture

```mermaid
flowchart LR
  SHELL["ExoWebTUI Presenter and WorkbenchWindowHost"]
  TILE["TiledWorkspace and Mobile Single-Window Mode"]
  SHADER["5-Pass WebGL2 Stack (CRT, VHS, Phosphor, Degauss)"]
  BRIDGE["ulgExoWebTuiBridge (Theme Sync and openSiblingLab)"]
  LABS["Live WebGPU Labs (Universes, Studio, Dynamics, Nuclear, Bio)"]
  CAPS["PeerCompute Capability Probe and Workload Scaler"]

  SHELL --> TILE
  SHELL --> SHADER
  TILE --> BRIDGE
  BRIDGE --> LABS
  CAPS --> LABS
```

## Key capabilities

- **Multi-Window Tiling & Mobile Adaptation:** Desktop viewports support floating, snapped, and tiled WebGPU lab windows via `@exotui`'s `TiledWorkspace` and `WorkbenchWindowHost`, while narrow viewports switch cleanly into a single-window phone workspace.
- **Synchronized Retro Shaders & Themes:** Choosing Section 9, Paper Light, Amber, or Matrix updates both the shell chrome and every mounted child lab in lockstep, paired with optional CRT curvature, scanlines, VHS noise, phosphor persistence, and interactive degauss wobble.
- **Hardware-Aware Sizing:** Integrates `ulgPeerComputeCapabilities.js` to probe WebGPU adapter limits and size particle counts cleanly per device.

## Links

- **Launch ULG ExoWebTUI Desktop:** [https://tsotchke-corporation.github.io/ulg/desktop.html](https://tsotchke-corporation.github.io/ulg/desktop.html)
- **ULG Overview & Source:** [ULG — Universal Law Graph](../overview/README.md) · [GitHub](https://github.com/Tsotchke-Corporation/ulg)
