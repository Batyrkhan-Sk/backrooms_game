import * as THREE from "three";
import { CONFIG } from "../core/Config";
import { ChunkManager } from "../world/ChunkManager";
import { hashFloat } from "../core/Random";

interface DynLight {
  light: THREE.PointLight;
  spotKey: string;
  flickerSeed: number;
  failTimer: number;
  failing: boolean;
}

/**
 * A small pool of real point lights is recycled across the nearest ceiling
 * fixtures (the rest of the illumination is faked by ambient light + emissive
 * panels). Each active light buzzes with subtle flicker and can briefly fail,
 * producing the unstable fluorescent feel without breaking the perf budget.
 */
export class LightingSystem {
  private pool: DynLight[] = [];
  private ambient: THREE.AmbientLight;
  private hemi: THREE.HemisphereLight;

  constructor(
    scene: THREE.Scene,
    private chunks: ChunkManager
  ) {
    scene.fog = new THREE.Fog(CONFIG.FOG_COLOR, CONFIG.FOG_NEAR, CONFIG.FOG_FAR);
    scene.background = new THREE.Color(CONFIG.FOG_COLOR);

    // Keep the Backrooms always faintly visible — never true darkness.
    this.ambient = new THREE.AmbientLight(0xb8a96a, 0.55);
    this.hemi = new THREE.HemisphereLight(0xd8c878, 0x4a4326, 0.45);
    scene.add(this.ambient, this.hemi);

    for (let i = 0; i < CONFIG.MAX_DYNAMIC_LIGHTS; i++) {
      const light = new THREE.PointLight(0xfff2cf, 0, 14, 2);
      light.visible = false;
      scene.add(light);
      this.pool.push({ light, spotKey: "", flickerSeed: i * 13.37, failTimer: 0, failing: false });
    }
  }

  /** Approximate 0..1 brightness at a world point (ambient floor + nearby lights). */
  brightnessAt(pos: THREE.Vector3): number {
    let b = 0.32; // ambient floor — never pitch black
    for (const dyn of this.pool) {
      if (!dyn.light.visible) continue;
      const dx = dyn.light.position.x - pos.x;
      const dz = dyn.light.position.z - pos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const falloff = Math.max(0, 1 - dist / 8);
      b += dyn.light.intensity * 0.3 * falloff * falloff;
    }
    return Math.max(0, Math.min(1, b));
  }

  /** Tweak overall light level (used by the sanity system to dim the world). */
  setMood(intensityScale: number): void {
    this.ambient.intensity = 0.55 * intensityScale;
    this.hemi.intensity = 0.45 * intensityScale;
  }

  update(dt: number, time: number, playerPos: THREE.Vector3): void {
    const spots = this.chunks.collectLightSpots();
    // Find the N nearest fixtures to the player.
    spots.sort((a, b) => {
      const da = (a.x - playerPos.x) ** 2 + (a.z - playerPos.z) ** 2;
      const db = (b.x - playerPos.x) ** 2 + (b.z - playerPos.z) ** 2;
      return da - db;
    });

    for (let i = 0; i < this.pool.length; i++) {
      const dyn = this.pool[i];
      const spot = spots[i];
      if (!spot) {
        dyn.light.visible = false;
        continue;
      }
      const key = `${spot.x.toFixed(1)},${spot.z.toFixed(1)}`;
      if (key !== dyn.spotKey) {
        dyn.spotKey = key;
        dyn.light.position.set(spot.x, CONFIG.WALL_HEIGHT - 0.2, spot.z);
        dyn.failing = false;
        dyn.failTimer = 2 + hashFloat(Math.round(spot.x), Math.round(spot.z), 3) * 8;
      }
      dyn.light.visible = true;

      // Occasional full failure (light goes out for a beat, then recovers).
      dyn.failTimer -= dt;
      if (dyn.failTimer <= 0) {
        dyn.failing = !dyn.failing;
        dyn.failTimer = dyn.failing ? 0.05 + Math.random() * 0.5 : 4 + Math.random() * 12;
      }

      // Fluorescent buzz flicker — mostly steady with rare dips.
      const f = dyn.flickerSeed;
      let flicker =
        0.85 +
        0.1 * Math.sin(time * 37 + f) +
        0.05 * Math.sin(time * 91.3 + f * 2.1);
      // Rare sharp dropouts.
      if (Math.sin(time * 2.1 + f) > 0.995) flicker *= 0.3;

      const base = dyn.failing ? 0.0 : 1.0;
      dyn.light.intensity = base * Math.max(0, flicker) * 2.0;
    }
  }
}
