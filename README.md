# Null-Project

Browser F1 game built with Three.js and Rapier 3D.

## Run locally

```bash
cd f1-web
npm ci
npm run dev
```

## Checks

```bash
cd f1-web
npm run test:run
npm run build
```

CI runs the same web tests and production build on pushes and pull requests.

## Architecture

The active vehicle physics runtime is Rapier 3D in `f1-web/src/rapierVehicle.ts`.
The `f1-physics` Rust crate and generated WASM files are legacy experimental code and are not loaded by the current game.

## Controls

- `W` / `↑`: throttle
- `S` / `↓`: brake
- `A,D` / `←,→`: steering
- `C`: cockpit/chase camera
- `R`: reset the car
- Touch controls are available on mobile devices.
