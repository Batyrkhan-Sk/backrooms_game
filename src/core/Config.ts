/**
 * Central tuning constants for the whole game. Keeping these in one place makes
 * the "feel" of the Backrooms easy to tweak without hunting through systems.
 */
export const CONFIG = {
  // World seed — change this for a different (but still deterministic) reality.
  SEED: 1337,

  // Grid: the world is an infinite lattice of square cells.
  CELL_SIZE: 4, // metres per cell
  CHUNK_CELLS: 5, // cells per chunk edge -> 20m x 20m chunks (per spec)
  WALL_HEIGHT: 3,
  WALL_THICKNESS: 0.28,
  PILLAR_SIZE: 0.65,

  // Streaming
  CHUNK_RADIUS: 2, // chunks loaded in each direction -> (2*2+1)^2 = 25 active max
  CHUNK_UNLOAD_RADIUS: 3,

  // Generation densities (0..1) — kept low so the space feels open and empty.
  WALL_DENSITY: 0.16,
  PILLAR_DENSITY: 0.1,
  LIGHT_SPACING: 2, // a ceiling light every N cells

  // Player
  PLAYER_RADIUS: 0.32,
  EYE_HEIGHT: 1.7,
  CROUCH_HEIGHT: 1.0,
  WALK_SPEED: 3.0,
  SPRINT_SPEED: 5.6,
  CROUCH_SPEED: 1.5,
  ACCEL: 12,

  // Atmosphere
  FOG_NEAR: 6,
  FOG_FAR: 34,
  FOG_COLOR: 0x9a8d4a,

  // Dynamic light pool size (perf-bound)
  MAX_DYNAMIC_LIGHTS: 7,
} as const;

export const CHUNK_SIZE = CONFIG.CELL_SIZE * CONFIG.CHUNK_CELLS;
