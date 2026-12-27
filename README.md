# FirstTake

**A browser Formula 1 racing game built with Three.js and Rapier 3D.**

![GitHub Actions CI](https://github.com/Ronin-d3v/Null-Project/actions/workflows/ci.yml/badge.svg)

| TypeScript | Three.js | Rapier 3D | Vite |
| --- | --- | --- | --- |
| ![TypeScript](docs/icons/typescript.svg) | ![Three.js](docs/icons/threedotjs.svg) | ![Rapier 3D](docs/icons/rapier.svg) | ![Vite](docs/icons/vite.svg) |
| Vitest | GitHub Actions | Rust (legacy) | GitHub |
| ![Vitest](docs/icons/vitest.svg) | ![GitHub Actions](docs/icons/githubactions.svg) | ![Rust](docs/icons/rust.svg) | ![GitHub](docs/icons/github.svg) |

## Features

- Real SF-25 cockpit visuals and a Silverstone Raceline environment
- Rapier rigid-body chassis with four raycast wheel contact points
- Speed-sensitive rear-wheel drive, steering, suspension and aerodynamic downforce
- Cockpit and chase cameras, keyboard controls and touch controls
- Real-asset regression tests and GitHub Actions CI

## Quick start

Requires Node.js 22+ and npm.

```bash
git clone https://github.com/Ronin-d3v/Null-Project.git
cd Null-Project/f1-web
npm ci
npm run dev
```

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Throttle | `W` / `↑` | Gas pedal |
| Brake | `S` / `↓` | Brake pedal |
| Steering | `A`, `D` / `←`, `→` | Racing wheel |
| Camera | `C` | Settings panel |
| Reset vehicle | `R` | Settings panel |

## Checks

```bash
cd f1-web
npm run test:run
npx tsc --noEmit
npm run build
```

CI runs the web tests and production build on pushes and pull requests.

## Architecture

- `f1-web/src/rapierVehicle.ts` — active Rapier vehicle runtime and environment collisions
- `f1-web/src/aero.ts` — speed-squared drag and downforce model
- `f1-web/src/carVisual.ts` — GLB wheel, steering and cockpit visual adapter
- `f1-physics` — legacy Rust/WASM experiment; it is not loaded by the current game

## Authors & credits

- **P4 Cloud** — development studio
- **[@kimi_svga](https://github.com/kimi_svga)** — project developer
- **Mistral Vibe** — AI coding agent and co-author

## Asset credits

- SF-25 model by **Abu Saif**, [CC BY 4.0](https://sketchfab.com/3d-models/ferrari-sf-25-11b53fd8dc324ab7b7fed6b43c62e398)
- README icons from [Simple Icons](https://github.com/simple-icons/simple-icons) (CC0-1.0) and [Lucide](https://github.com/lucide-icons/lucide) (ISC)
- Icon sources and license texts are collected in [`docs/icons`](docs/icons/README.md)

## Contributing

Open a focused pull request, include regression tests for behavior changes, and keep generated assets and local dependencies out of the commit.
