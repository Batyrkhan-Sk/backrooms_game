import * as THREE from "three";
import { CONFIG, CHUNK_SIZE } from "../core/Config";
import { WorldGen } from "./WorldGen";
import { Chunk, ChunkSharedAssets, LightSpot } from "./Chunk";
import { TextureLibrary } from "./Textures";

/**
 * Streams chunks in/out around the player. Keeps shared geometry/materials so
 * only per-chunk instance buffers and floor/ceiling quads are (de)allocated.
 * Active chunk count stays at (2*radius+1)^2 — 25 with the default radius.
 */
export class ChunkManager {
  private chunks = new Map<string, Chunk>();
  private assets: ChunkSharedAssets;
  private root = new THREE.Group();
  private lastChunkX = Number.NaN;
  private lastChunkY = Number.NaN;

  constructor(
    scene: THREE.Scene,
    public gen: WorldGen,
    tex: TextureLibrary
  ) {
    scene.add(this.root);

    const wallMat = new THREE.MeshStandardMaterial({
      map: tex.wallpaper,
      roughness: 0.95,
      metalness: 0,
    });
    // Wallpaper texture maps onto unit box faces; tune so it reads per-wall.
    const pillarMat = wallMat;

    this.assets = {
      boxGeo: new THREE.BoxGeometry(1, 1, 1),
      panelGeo: new THREE.PlaneGeometry(1, 1),
      wallMat,
      pillarMat,
      floorMat: new THREE.MeshStandardMaterial({ map: tex.carpet, roughness: 1, metalness: 0 }),
      ceilingMat: new THREE.MeshStandardMaterial({ map: tex.ceiling, roughness: 1, metalness: 0 }),
      panelMat: new THREE.MeshStandardMaterial({
        map: tex.lightPanel,
        emissive: new THREE.Color(0xfff7d8),
        emissiveMap: tex.lightPanel,
        emissiveIntensity: 1.4,
        roughness: 1,
        metalness: 0,
      }),
    };
  }

  worldToChunk(x: number, z: number): { cx: number; cy: number } {
    return { cx: Math.floor(x / CHUNK_SIZE), cy: Math.floor(z / CHUNK_SIZE) };
  }

  update(playerX: number, playerZ: number): void {
    const { cx, cy } = this.worldToChunk(playerX, playerZ);
    if (cx === this.lastChunkX && cy === this.lastChunkY) return;
    this.lastChunkX = cx;
    this.lastChunkY = cy;

    const r = CONFIG.CHUNK_RADIUS;
    // Spawn missing chunks within radius.
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const key = `${cx + i},${cy + j}`;
        if (!this.chunks.has(key)) {
          const chunk = new Chunk(cx + i, cy + j, this.gen, this.assets);
          this.root.add(chunk.group);
          this.chunks.set(key, chunk);
        }
      }
    }

    // Despawn chunks beyond the unload radius.
    const ur = CONFIG.CHUNK_UNLOAD_RADIUS;
    for (const [key, chunk] of this.chunks) {
      if (Math.abs(chunk.cx - cx) > ur || Math.abs(chunk.cy - cy) > ur) {
        chunk.dispose();
        this.chunks.delete(key);
      }
    }
  }

  /** Force a single chunk to rebuild (used after an anomaly mutates geometry). */
  rebuildChunkAt(worldX: number, worldZ: number): void {
    const { cx, cy } = this.worldToChunk(worldX, worldZ);
    const key = `${cx},${cy}`;
    const existing = this.chunks.get(key);
    if (existing) existing.dispose();
    const chunk = new Chunk(cx, cy, this.gen, this.assets);
    this.root.add(chunk.group);
    this.chunks.set(key, chunk);
  }

  /** All lit ceiling-light positions across active chunks. */
  collectLightSpots(): LightSpot[] {
    const out: LightSpot[] = [];
    for (const chunk of this.chunks.values()) out.push(...chunk.lightSpots);
    return out;
  }

  get activeCount(): number {
    return this.chunks.size;
  }
}
