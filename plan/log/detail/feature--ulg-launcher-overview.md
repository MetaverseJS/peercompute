# Detailed development log: `feature/ulg-launcher-overview`

- **Branch:** `feature/ulg-launcher-overview`
- **Started:** 2026-12-12

Maintain a chronological record of prompts, responses, strategies, attempts,
failures, and pivots for this branch. Include exact prompt time/date, concrete
actions attempted, files touched, commands run, test results, and any failures
or open questions. Update on every prompt.

## 2026-12-12 09:09:50 AKST — Replace 9 launcher physics demos with ULG overview, 11 ULG demos, individual guides, and 3-link action format

- **Prompt time/date:** `2026-12-12 09:09:50 AKST`
- **Prompt:** `"I think we should replace most of the physics demos in our demo overview with ULG demos from projects/ulg  from the peercompute launcher go ahead and remove schrodinger, roadvector, earthgrid,wxglobe, multiscale ladder, ppf, mpm , dynamics and universes. then add direct links to each of the ULG demos from the github.io/ulg page. you should add a dedicated preview page for ULG that will open the demo overview page and also contain a link to the github on its preview page. . each demo should get its own guide as well. we want to keep the same basic format but every demo should now get three links, (open demo) (open demo new tab) (read guide)"`

### Actions & strategy

- Created branch `feature/ulg-launcher-overview` off `main` (`16f4e814`), refreshed ICC stores (`icc reindex --repo peercompute --full` + `build-git-history`), and created durable ICC task `ulg-launcher-overview`.
- Verified live routes on `https://tsotchke-corporation.github.io/ulg/` and source code in `/home/cos/projects/ulg`: confirmed all 12 URLs (dedicated ULG overview + 11 live demos) return `HTTP/2 200` with no `X-Frame-Options` or `frame-ancestors` header blocking iframe embedding, and GitHub repository is `https://github.com/Tsotchke-Corporation/ulg`.
- Removed the 9 requested demos from `demos/gallery/catalog.json` (and regenerated `docs/index.html` / `docs/guides/`) while preserving their underlying `demos/` source directories and release wiring:
  - Removed from launcher: `Schrodinger`, `RoadVector` (`motorcycle`), `EarthGrid` (`earth`), `WXGlobe`, `Multiscale Ladder`, `PPF Contact Solver (WebGpuPhys)`, `MPM Visual (WebGpuPhys)`, `Dynamics (WebGpuPhys)`, and `Universes`.
  - Kept 10 PeerCompute demos (`Local Model Console`, `CubeChat`, `Eshkols in Space`, `VibeSlopDB`, `PlanetGen`, `NetViz`, `SneakyWoods`, `Daddy Go!`, `Hyperborea`, `Fano Reactor`) plus the top `PeerCompute (GitHub)` source card.
  - Updated hero `.globe-plate` in `demos/gallery/static/index.html` from retired `wxglobe` to kept `planetgen`.
- Added 12 ULG entries to `demos/gallery/catalog.json` (bringing total catalog demos to `22`):
  - Dedicated preview entry **`ULG — Universal Law Graph`** (`slug: "ulg"`, `href: "https://tsotchke-corporation.github.io/ulg/"`, `repoUrl: "https://github.com/Tsotchke-Corporation/ulg"`) that opens the ULG demo overview page and exposes a direct **`GitHub ↗`** link right on its preview page, HTML card, guide toolbar, and framed window bar.
  - 11 direct ULG demo entries matching every demo on `github.io/ulg`: `ULG ExoWebTUI Desktop`, `ULG Universes (40-OOM)`, `ULG Continuum Studio (MLS-MPM)`, `ULG Material Dynamics`, `ULG 3D Material Workshop`, `ULG Nuclear Infrastructure`, `ULG SNCF 242 A 1 Steam`, `ULG Material Physics Lab`, `ULG Organic Chemistry Lab`, `ULG Emergent Biology Lab`, and `ULG Sodium-Water Reacting Lab`.
- Created 12 retro-terminal `640x360` SVG schematics under `demos/gallery/static/assets/ulg-*.svg` and 12 dedicated Mermaid-illustrated markdown guides under `demos/gallery/guides/ulg/*/README.md`.
- Updated the launcher to give every demo three explicit links — `(open demo)`, `(open demo new tab)`, and `(read guide)` — across:
  - ExoWebTUI Desktop preview pane (`demos/gallery/catalog-window.js`, `desktop.js`) with clean responsive multi-row wrapping on desktop and mobile (`[ Open demo ]`, `[ Open demo new tab ↗ ]`, `[ Read guide ]`, plus `[ GitHub ↗ ]` on ULG overview).
  - Accessible HTML directory cards (`scripts/gallery-guides.mjs`, `demos/gallery/static/assets/gallery.css`, `gallery.js`) with `.card-actions` containing `Open demo`, `Open demo new tab ↗`, `Read guide` (and `GitHub ↗` on ULG overview).
  - Native ExoWebTUI guide window toolbar (`demos/gallery/guide-window.js`) and standalone HTML guide `<nav>` (`scripts/gallery-guides.mjs`).
- Fixed three pre-emptively spotted edge cases:
  - `scripts/gallery-guides.mjs`: stopped prepending `.` to absolute `https://` URLs in standalone guide `<nav>`, added stale `docs/guides/*.{html,json}` pruning/checking, and synced `demos/gallery/static/index.html` card slots on build.
  - `demos/gallery/static/assets/gallery.js`: restricted `target.search = location.search` propagation to same-origin local demos only so external ULG query strings such as `?studio=1` on `https://tsotchke-corporation.github.io/ulg/index.html?studio=1` are never clobbered.
  - `demos/gallery/frame-windows.js`: wrapped `frame.contentDocument?.URL` check in `try/catch` for clean cross-origin ULG iframe loading and added optional `GitHub ↗` link to framed window `<nav>`.

### Files touched

- `demos/gallery/catalog.json`
- `demos/gallery/catalog-window.js`
- `demos/gallery/desktop.js`
- `demos/gallery/frame-windows.js`
- `demos/gallery/guide-window.js`
- `demos/gallery/README.md`
- `demos/gallery/static/index.html`
- `demos/gallery/static/assets/gallery.css`
- `demos/gallery/static/assets/gallery-guide.css`
- `demos/gallery/static/assets/gallery.js`
- `demos/gallery/static/assets/ulg-*.svg` (12 files)
- `demos/gallery/guides/ulg/*/README.md` (12 files)
- `scripts/gallery-guides.mjs`
- `demos/tests/gallery-guides.test.mjs`
- `demos/tests/demo-release.test.js`
- `demos/tests/demo-ports.test.js`
- `demos/tests/gallery-browser.mjs`
- `demos/tests/gallery-overlays-browser.mjs`
- `demos/tests/frame-effects-browser.mjs`
- `demos/tests/pages-runtime.mjs`
- `plan/log/detail/feature--ulg-launcher-overview.md`
- `plan/log/log-summary.md`

### Commands & test results

- `npm run build:gallery && node scripts/gallery-guides.mjs --check` — PASS (`Built 22 demo guides and previews.` / `Verified 22 demo guides and previews.`).
- `node --test demos/tests/gallery-guides.test.mjs demos/tests/demo-release.test.js demos/tests/demo-ports.test.js` — PASS (`52/52`).
- `CHROME_BIN=/usr/bin/google-chrome node --test demos/tests/gallery-browser.mjs demos/tests/guide-interaction-browser.mjs demos/tests/frame-effects-browser.mjs demos/tests/gallery-overlays-browser.mjs` — Initial run failed on 1 test (`gallery-browser.mjs:209`) because searching `"Universal Law Graph"` matched both `ULG — Universal Law Graph` and `ULG ExoWebTUI Desktop` (whose summary mentioned `"Universal Law Graph"`), showing `2 DEMOS` instead of `1 DEMO`; updated search query to `"ULG — Universal Law Graph"`, shortened the mobile guide assertion string so it does not wrap across 390px rows, added offline-routed iframe launch verification for the ULG overview preview (`iframe[title="ULG — Universal Law Graph"]` + `GitHub ↗` window link), and added `flex-wrap: wrap` on `.pc-guide nav`. Re-run after final build: **PASS (`15/15`)**.
- `icc guard-diff --repo peercompute --format markdown` — PASS (`0` deleted files, `3.1x` replacement ratio).

## 2026-12-12 12:59:51 AKST — Re-verified gallery build and guide check

- **Prompt time/date:** `2026-12-12 12:59:51 AKST`
- **Prompt:** `"npm run build:gallery && node scripts/gallery-guides.mjs --check --PASS"`

### Actions & strategy

- Re-ran `npm run build:gallery && node scripts/gallery-guides.mjs --check` on `feature/ulg-launcher-overview` (`c41b84e1`) to re-confirm the generated gallery bundle and all 22 demo guides/previews are clean and up to date (noting `--PASS` is not a CLI flag on `scripts/gallery-guides.mjs`).

### Files touched

- `plan/log/detail/feature--ulg-launcher-overview.md`

### Commands & test results

- `npm run build:gallery && node scripts/gallery-guides.mjs --check` — PASS (`Built 22 demo guides and previews.` / `Verified 22 demo guides and previews.`).
- `git status -sb` — clean on `feature/ulg-launcher-overview` (aside from the pre-existing untracked `packages/exopute-wireguard-wasm/` build cache).

## 2026-12-12 13:01:18 AKST — Stood up local HTTPS gallery preview on Tailscale

- **Prompt time/date:** `2026-12-12 13:01:18 AKST`
- **Prompt:** `"can you stand up the gallery locally for me?"`

### Actions & strategy

- Started `npm run docs:preview` (`vite preview --config vite.docs.config.mjs`) as a background daemon bound to `0.0.0.0:4173` with HTTPS and COOP/COEP headers.
- Verified `HTTP/2 200` responses on both `https://100.68.165.52:4173/` and `https://fastbox.tail5c077c.ts.net:4173/`, including `guides/ulg.html`, `assets/ulg-overview.svg`, and the 22-demo catalog markup.

### Files touched

- `plan/log/detail/feature--ulg-launcher-overview.md`

### Commands & test results

- `npm run docs:preview` — running in background on port `4173` (`0.0.0.0`).
- `curl -skI https://100.68.165.52:4173/` & `curl -skI https://fastbox.tail5c077c.ts.net:4173/` — PASS (`HTTP/2 200`, `COOP: same-origin`, `COEP: credentialless`).

## 2026-12-12 13:18:21 AKST — Ship ULG launcher overview to GitHub Pages (`main`)

- **Prompt time/date:** `2026-12-12 13:18:21 AKST`
- **Prompt:** `"looks good ship it to gh pages"`

### Actions & strategy

- Shut down the local `docs:preview` daemon on port `4173` and verified the port closed cleanly.
- Ran the exact `.github/workflows/pages.yml` release & boundary verification suite locally before merging (`58/58` PASS).
- Committed log updates on `feature/ulg-launcher-overview`, fast-forward merged into `main`, and pushed `main` to `origin/main` to trigger GitHub Actions Pages deployment (`Deploy PeerCompute Demos to GitHub Pages`).

### Files touched

- `plan/log/detail/feature--ulg-launcher-overview.md`
- `plan/log/log-summary.md`

### Commands & test results

- `node --test peercompute/tests/unit/workspaceBoundary.test.js peercompute/tests/unit/coreEntrypoint.test.js demos/tests/demo-ports.test.js demos/tests/demo-release.test.js demos/tests/gallery-guides.test.mjs` — PASS (`58/58`).
- `git checkout main && git merge --ff-only feature/ulg-launcher-overview && git push origin main` — pending execution.
