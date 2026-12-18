# Architecture and decomposition roadmap

## Current shape

The game is a client-only ES module application. It has no server-side simulation: Vite is the development/build host, Three.js renders the scene, and `build/offline.js` packages the production asset graph for the service worker. The `src` tree contains hundreds of feature modules and tests exercise simulation, scene construction, packaging, and artwork contracts.

Most feature work is already split by behavior: vehicle motion, driver cameras, audio, weather, traffic, pedestrian movement, photo mode, the cable car, Chinatown, the café, Paloma Cinema, Motorworks, and the waterfront have separate modules. The main architecture problem is not that every source file is monolithic; it is the integration seam. `src/game.js` is now roughly 1,100 lines after the first bootstrap and input extractions, but still owns mutable session state, persistence/restoration, simulation updates, frame scheduling, and render passes. The largest procedural construction files are `car-model.js`, `cockpit.js`, `car.js`, `street-materials.js`, and `traffic.js`.

## Target boundaries

Keep the entrypoint as a composition root, not a second implementation of each subsystem. Build toward these dependency directions:

1. **Platform and rendering:** WebGL context, renderer, canvas lifecycle, graphics settings, offline status.
2. **World assembly:** terrain, buildings, districts, vegetation, waterfront, and static scenery. These factories receive a scene and return update/dispose operations.
3. **Simulation:** movement, traffic, cable car, fares, collisions, time/weather. It advances from an explicit fixed-step state and does not read the DOM.
4. **Presentation:** cameras, render passes, reflections, HUD/map/dialogs, audio. It observes simulation state and emits intent; it does not own the physics clock.
5. **Session and persistence:** snapshots, migrations, save/restore, deterministic replay, recording and reports.
6. **Composition:** `game.js` wires these contracts together and selects free-roam, tour, replay, recording, and stepped-capture modes.

Dependencies should flow from composition into subsystems through narrow constructor arguments. Avoid new cross-feature imports, hidden reads of global DOM state in simulation, mutable `scene.userData` as an undocumented service locator, and replacing a shared subsystem with another copy during restore.

## Migration sequence

This is deliberately incremental; a one-shot rewrite would make it difficult to distinguish regressions in a deterministic simulation and offline release pipeline.

### Phase 1 — Make boot an explicit boundary (started)

`src/game-bootstrap.js` now owns WebGL renderer/context setup and creation of graphics, sky, and world environment services. It returns one environment object to `game.js`; the gameplay entrypoint retains ownership of district-specific assembly and runtime state. Keep browser smoke coverage on this boundary because it requires a real WebGL implementation.

### Phase 2 — Extract session lifecycle

Move save validation, migration, restoration, and restart staging out of `game.js` into a session coordinator. Pass vehicle, traffic, weather, camera, and activity adapters explicitly. Preserve these contracts: replay restores deterministic seed positions; old saves remain migratable; failed restores have no partial side effects; updates never discard a confirmed save.

### Phase 3 — Separate input intent from simulation state (started)

`src/game-input.js` now owns keyboard normalization and keyboard, pointer, wheel, and blur/focus-loss routing. Mode-specific actions are passed in explicitly, held-key cleanup is contained in the adapter, and `game.js` consumes its controller-edge state. Next, move the gamepad polling adapter behind the same semantic intent boundary. Add focused tests for remapping, held keys, focus loss, and menu capture as those contracts move.

### Phase 4 — Split the fixed-step runtime and presentation loop

Give the simulation one explicit step contract and move fixed-step accumulation, pause/visibility handling, and replay stepping into a runtime driver. Move draw orchestration into a renderer/presentation coordinator. Keep frame ordering fixed: input sampling → simulation step → pursuit/traffic follow-up → HUD/audio/camera → render → record sample. Retain the current stepped-capture path and exact 60 Hz replay results.

### Phase 5 — Subdivide construction hotspots by ownership

Split the vehicle model into shared materials/geometry, exterior shell and fascia, doors/glazing, and interior assemblies; split the cockpit into shared upholstery/batching, instruments/displays, and dashboard variants. Split `car.js` by shader/material, vehicle assembly, and culling/animation only where the contracts can be isolated. Keep geometry and performance budgets attached to the resulting parts. Do not split solely to reduce line counts.

### Phase 6 — Make the existing feature tree easier to navigate

Group modules by stable domain (`vehicles`, `characters`, `districts`, `weather`, `presentation`, `audio`, `session`) after import boundaries and test fixtures are stable. Prefer explicit index modules only at domain boundaries. Avoid an all-at-once file move: the standalone exporter, art tools, tests, and offline manifest all depend on source paths.

## Guardrails and acceptance

- Preserve `npm test`, deterministic route/replay fixtures, artwork validation, portable release checks, and offline-worker integrity tests.
- `npm run build` enforces current compressed JS budgets (850 KiB total / 650 KiB per chunk); splitting is not a performance win if it increases total transfer or startup work.
- `npm run test:browser` is an optional Playwright/Chromium smoke test for actual production startup, WebGL 2, module chunk delivery, pause/resume, and uncaught browser errors. Install its browser with `npx playwright install chromium` first.
- Each extraction should have a small public contract, focused unit tests where practical, and a full simulation/package test run before the next extraction.
- Refactor only: no controls, saves, routes, vehicle tuning, art fingerprints, offline pack semantics, or visuals should intentionally change in these steps.
