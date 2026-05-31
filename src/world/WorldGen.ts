import { CONFIG } from "../core/Config";
import { hashFloat } from "../core/Random";

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const MAX_RUN = 6; // longest deterministic wall run (cells)
const RUN_START_P = 0.07; // chance a wall run begins at a given cell
const BASE_WALL_P = 0.05; // sprinkle of short standalone walls
const RUN_GAP_P = 0.22; // chance a cell inside a run is a doorway gap

/**
 * The single source of truth for "what exists where". Pure deterministic
 * functions of integer coordinates + seed, with a thin override layer so the
 * AnomalySystem can mutate reality (add/remove walls & props) at runtime.
 *
 * Both rendering (Chunk) and collision (Player) read from the same functions,
 * which guarantees you can never walk through a wall you can see — or vice versa.
 */
export class WorldGen {
  seed = CONFIG.SEED;
  private wallOverrides = new Map<string, boolean>();

  // ---- Walls ------------------------------------------------------------

  /** Spawn clearing so the player never starts boxed in. */
  private nearSpawn(cx: number, cy: number): boolean {
    return Math.abs(cx) <= 1 && Math.abs(cy) <= 1;
  }

  private runWall(line: number, idx: number, salt: number): boolean {
    for (let k = 0; k <= MAX_RUN; k++) {
      const start = idx - k;
      if (hashFloat(this.seed, line, start, salt) < RUN_START_P) {
        const len = 2 + Math.floor(hashFloat(this.seed, line, start, salt + 1) * (MAX_RUN - 1));
        if (k < len) {
          // Punch the occasional doorway through a long run.
          if (hashFloat(this.seed, line, idx, salt + 2) < RUN_GAP_P) return false;
          return true;
        }
      }
    }
    return false;
  }

  /** Vertical wall on the east edge of cell (cx,cy). */
  wallEast(cx: number, cy: number): boolean {
    const o = this.wallOverrides.get(`E${cx},${cy}`);
    if (o !== undefined) return o;
    if (this.nearSpawn(cx, cy)) return false;
    // Runs travel along the vertical line x = cx+1, indexed by cy.
    if (this.runWall(cx, cy, 401)) return true;
    return hashFloat(this.seed, cx, cy, 17) < BASE_WALL_P;
  }

  /** Horizontal wall on the north edge of cell (cx,cy). */
  wallNorth(cx: number, cy: number): boolean {
    const o = this.wallOverrides.get(`N${cx},${cy}`);
    if (o !== undefined) return o;
    if (this.nearSpawn(cx, cy)) return false;
    // Runs travel along the horizontal line y = cy+1, indexed by cx.
    if (this.runWall(cy, cx, 811)) return true;
    return hashFloat(this.seed, cx, cy, 29) < BASE_WALL_P;
  }

  setWallOverride(axis: "E" | "N", cx: number, cy: number, exists: boolean | null) {
    const key = `${axis}${cx},${cy}`;
    if (exists === null) this.wallOverrides.delete(key);
    else this.wallOverrides.set(key, exists);
  }

  // ---- Pillars (at integer grid corners) --------------------------------

  pillarAt(gx: number, gy: number): boolean {
    if (Math.abs(gx) <= 1 && Math.abs(gy) <= 1) return false;
    return hashFloat(this.seed, gx, gy, 53) < CONFIG.PILLAR_DENSITY;
  }

  // ---- Ceiling lights ---------------------------------------------------

  lightAt(cx: number, cy: number): boolean {
    const s = CONFIG.LIGHT_SPACING;
    return ((cx % s) + s) % s === 0 && ((cy % s) + s) % s === 0;
  }

  /** A stable per-light flag for whether a light is "dead" (never lights). */
  lightDead(cx: number, cy: number): boolean {
    return hashFloat(this.seed, cx, cy, 97) < 0.06;
  }

  // ---- Collision --------------------------------------------------------

  /** Gather wall/pillar AABBs near a world point for collision resolution. */
  collidersNear(x: number, z: number, radius: number): AABB[] {
    const cs = CONFIG.CELL_SIZE;
    const t = CONFIG.WALL_THICKNESS;
    const half = t / 2;
    const pHalf = CONFIG.PILLAR_SIZE / 2;
    const out: AABB[] = [];

    const c0x = Math.floor((x - radius) / cs) - 1;
    const c1x = Math.floor((x + radius) / cs) + 1;
    const c0y = Math.floor((z - radius) / cs) - 1;
    const c1y = Math.floor((z + radius) / cs) + 1;

    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cy = c0y; cy <= c1y; cy++) {
        // East wall: plane at x=(cx+1)*cs spanning z in [cy*cs,(cy+1)*cs].
        if (this.wallEast(cx, cy)) {
          const wx = (cx + 1) * cs;
          out.push({ minX: wx - half, maxX: wx + half, minZ: cy * cs, maxZ: (cy + 1) * cs });
        }
        // North wall: plane at z=(cy+1)*cs spanning x in [cx*cs,(cx+1)*cs].
        if (this.wallNorth(cx, cy)) {
          const wz = (cy + 1) * cs;
          out.push({ minX: cx * cs, maxX: (cx + 1) * cs, minZ: wz - half, maxZ: wz + half });
        }
        // Pillar at this cell's lower-left grid corner (cx,cy).
        if (this.pillarAt(cx, cy)) {
          const px = cx * cs;
          const pz = cy * cs;
          out.push({ minX: px - pHalf, maxX: px + pHalf, minZ: pz - pHalf, maxZ: pz + pHalf });
        }
      }
    }
    return out;
  }
}
