# LEVEL 0 — Backrooms

A browser-based first-person liminal horror game inspired by Backrooms Level 0.
Built with **Three.js + TypeScript + Vite** and the **Web Audio API**. No binary
assets — every texture and sound is generated procedurally at runtime.

The focus is psychological horror: isolation, ambiguity, and the fear of getting
lost. There are no jump scares, no chases, no gore. Most sessions you will see
nothing at all — only hear, doubt, and wander.

## Run it

```bash
npm install
npm run dev      # start the dev server (opens the browser)
npm run build    # type-check + production build to dist/
npm run preview  # preview the production build
```

Click to begin (this also unlocks audio, per browser autoplay rules).

## Controls

| Key            | Action       |
| -------------- | ------------ |
| **W A S D**    | Move         |
| **Mouse**      | Look         |
| **Shift**      | Sprint       |
| **C / Ctrl**   | Crouch       |
| **Esc**        | Pause / release mouse |
| **`** (backtick) | Toggle debug readout |

No minimap. No compass. No objective markers. By design.

## Architecture

```
src/
  main.ts                 entry point
  core/
    Config.ts             all tuning constants in one place
    Game.ts               orchestrator + frame loop + system wiring
    Input.ts              keyboard + pointer-lock mouse
    Random.ts             deterministic hashing + seeded PRNG
  world/
    Textures.ts           procedural canvas textures (wallpaper, carpet, ...)
    WorldGen.ts           deterministic geometry + collision + anomaly overrides
    Chunk.ts              one 20x20m tile: InstancedMesh walls/pillars/lights
    ChunkManager.ts       streaming (load/unload around the player)
  player/
    Player.ts             FPS controller + circle-vs-AABB collision + head-bob
  systems/
    LightingSystem.ts     pooled dynamic lights, flicker, failures, fog
    AudioSystem.ts        synthesised ambience + occasional/rare positional SFX
    AnomalySystem.ts      out-of-view environmental changes (chairs, doorways)
    EntitySystem.ts       rare, distant, vanishing figures
    SanitySystem.ts       slow erosion -> hallucinations + post-FX pulses
  render/
    PostFX.ts             grain, vignette, chromatic aberration, sanity warp
  ui/
    HUD.ts                start/pause overlay + ambiguous status line
```

### Design notes

- **Determinism.** Everything in the world is a pure function of integer
  coordinates + `CONFIG.SEED`. Rendering and collision read the *same*
  `WorldGen` functions, so you can never walk through a wall you can see.
- **Performance.** 25 active chunks max; walls/pillars/light panels are
  `InstancedMesh`; only ~7 real point lights exist (recycled onto the nearest
  fixtures), the rest of the glow is faked with ambient light + emissive panels.
- **Anomalies & entities only change reality when you are not looking.** The
  intended reaction is always *"did I really see that?"* — never *"a monster
  attacked me."*

Tweak the feel in [`src/core/Config.ts`](src/core/Config.ts) (seed, densities,
fog, speeds, light pool size).
