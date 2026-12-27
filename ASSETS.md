# Assets and data

## Vinish.dev models

- **Formula Racer**, **Start Light Gantry**, and **Tyre Barrier** by vinish.dev.
- **Pit Garage Block**, **Covered Race Grandstand**, **Race Control Tower**, and **Track Corner with Gravel** by vinish.dev.
- Source: https://vinish.dev/free-3d-models/
- License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Required credit: “Formula Racer”, “Start Light Gantry”, “Tyre Barrier”, “Pit Garage Block”, “Covered Race Grandstand”, “Race Control Tower”, and “Track Corner with Gravel” by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0.
- Changes: models are positioned, rotated, scaled, and cloned for the Silverstone scene.

## Zwartkops Start Afternoon HDRI

- Source: [Poly Haven — Zwartkops Start Afternoon](https://polyhaven.com/a/zwartkops_start_afternoon)
- Download: https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/zwartkops_start_afternoon_1k.hdr
- License: [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- The 1K HDR image is used as the scene environment and background.

## Silverstone circuit data

- Source: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), `gb-1948` / Silverstone Circuit.
- License: MIT, Copyright (c) 2019-2025 Tomislav Bacinger.
- The original GeoJSON feature and its license are included in `f1-web/public/data/`.
- The JSON file in `public/data/silverstone.json` is a projected, meter-based version used by the legacy track tests.

## Raceline Silverstone scene and circuit data

- Source: [Raceline](https://github.com/aisaacs/raceline), Silverstone scene and circuit data.
- Files: `f1-web/public/models/silverstone-raceline.glb` and `f1-web/public/data/raceline-silverstone.json`.
- Original stylised scene artwork: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), Copyright (c) 2026 Braking Point contributors / Raceline.
- Map-derived positions and circuit geometry: © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), via [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT).
- Elevation from NASA SRTM, public domain; racing lines and corner data derived by Raceline.
- Changes: the scene was optimized with glTF-Transform using Meshopt compression and simplification while preserving the scene hierarchy. Geographic racing-line data is projected into the scene coordinate frame by the application.
- Required notices and license texts are included in `f1-web/public/data/RACELINE-NOTICE.txt`, `LICENSE-raceline-code.txt`, `LICENSE-raceline-data.txt`, `LICENSE-cc-by-sa-4.0.txt`, `LICENSE-f1-circuits.txt`, and `RACELINE-PROVENANCE.md`.
- Raceline is not affiliated with Formula 1, the FIA, or any circuit operator. The source provenance and its uncertainties are documented in the included provenance file.

## Ferrari SF-25 car model

- Source: [Ferrari SF-25 by Abu Saif on Sketchfab](https://sketchfab.com/3d-models/ferrari-sf-25-11b53fd8dc324ab7b7fed6b43c62e398).
- File: `f1-web/public/models/f1-sf25.glb`.
- License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Required credit: “Ferrari SF-25” by Abu Saif, CC BY 4.0.
- Changes: unused resources pruned, textures converted to WebP, Meshopt compression and geometry simplification applied for the browser game; mesh and material names are preserved.
- The Ferrari, FIA and sponsor marks remain the property of their respective owners. This is a non-commercial technical demo and is not affiliated with Ferrari, FIA, Formula 1 or any sponsor; CC BY 4.0 does not grant trademark rights.
- Notice and license: `f1-web/public/data/F1-CAR-NOTICE.txt` and `LICENSE-cc-by-4.0.txt`.
