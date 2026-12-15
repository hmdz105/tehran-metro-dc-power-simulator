# Tehran Metro AC Train — DC Power Supply Circuit Simulator (DKZ11A Sh.12)

Interactive, 100% offline-capable electrical schematic simulator for the **Tehran Metro AC Train (DKZ11A-00-00-000DY, Sheet 12)** 110VDC / 24VDC power supply circuit.

- **Live Online Demo (GitHub Pages):** https://hmdz105.github.io/tehran-metro-dc-power-simulator/
- **Simulation & Code:** Hamed Zafari — Tehran Urban & Suburban Railway Co. (TUSRC)

## Features

- **Full 4-Car Orthogonal SVG Schematic (`5140 × 1360`):** `M1/M2`, `Ma`, `T1/T2` (GB1/GB2, ACM1/ACM2, KC1–KC6, KM1–KM2, DX89 → MVB → VCU), and `Mc1/Mc2` (SBT, FBT, PVL1, DCCP1 24VDC + 5 cab loads).
- **9-Stage Bilingual Step-by-Step Walkthrough (EN / FA):** Visualizes relay coil energization/de-energization (Red/Blue glow), 1.0s mechanical contactor actuation delay, reverse battery charging (`103a`/`113a`), and 30s `KC3`/`KC4` off-delay shutdown with 5s VCU software ACM stop.
- **Real-Time Live Mode:** Press and hold `SBT` (Start) and `FBT` (Stop), trip/reset any MCB directly on the schematic or drawer, test 750VDC third-rail loss, and simulate `ACM1` fault isolation (Note 5).
- **Zero External Dependencies:** Native ES modules + pure CSS; works online via GitHub Pages or bundled into a single standalone offline HTML file.

## Project Structure

```text
├── index.html                      # Semantic HTML shell & SVG canvas
├── styles/
│   ├── main.css                    # Stylesheet entry point
│   ├── base.css                    # Reset, theme tokens, typography, layout
│   ├── header.css                  # Top header bar, buttons, badges
│   ├── viewport.css                # SVG viewport, camera toolbar, legend, wire animations
│   ├── drawer.css                  # Collapsible guide & controls drawer
│   └── responsive.css              # Mobile/tablet responsive split-screen rules
├── src/
│   ├── main.js                     # Application bootstrap & requestAnimationFrame loop
│   ├── state/
│   │   ├── constants.js            # Shared constants (RELAY_IDS, BUS_Y, delays, quick MCBs)
│   │   └── store.js                # Simulation state store & relay glow engine
│   ├── simulation/
│   │   ├── steps.js                # 9-stage sequential flow definitions (EN/FA + logic)
│   │   └── solver.js               # Step-mode & real-time live electrical solver
│   ├── schematic/
│   │   ├── registry.js             # Central SVG visual element registry
│   │   ├── primitives.js           # Reusable SVG primitives (wires, MCBs, diodes, relays)
│   │   ├── data/
│   │   │   ├── consumerBanks.js    # Declarative MCB consumer bank & 24VDC load definitions
│   │   │   └── coreSystems.js      # Declarative System 1 (GB1/ACM1) & System 2 (GB2/ACM2) configs
│   │   └── builder.js              # Orthogonal SVG schematic builder
│   ├── renderer/
│   │   └── visualRenderer.js       # Live SVG & telemetry DOM updater
│   └── ui/
│       ├── camera.js               # Pan, zoom, touch pinch, presets & auto-focus lock
│       └── controls.js             # Step/play controls, SBT/FBT, faults, MCB grid, shortcuts
├── scripts/
│   ├── dev-server.mjs              # Zero-dependency local HTTP server
│   └── build-offline.mjs           # Bundles into a single standalone offline HTML file
└── tests/
    └── simulation.test.mjs         # Node built-in unit tests for the electrical solver
```

## Local Development & Verification

Requires **Node.js 20+** (no `npm install` needed — zero external packages).

```bash
# Run local dev server (http://127.0.0.1:4173/)
npm run dev

# Run electrical solver unit tests
npm test

# Build a single self-contained offline HTML file (dist/tehran-metro-dc-simulator-offline.html)
npm run build:offline

# Run tests + build offline bundle
npm run check
```

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `→` / `←` | Next / Previous step |
| `Space` | Toggle Play / Pause Live Mode |
| `F` or `H` | Toggle Full-Screen Clean Diagram View |
| `L` | Toggle Camera Auto-Focus / View Lock |
