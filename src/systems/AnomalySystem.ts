import * as THREE from "three";
import { CONFIG } from "../core/Config";
import { WorldGen } from "../world/WorldGen";
import { ChunkManager } from "../world/ChunkManager";
import { Player } from "../player/Player";

/**
 * Reality is not stable. The anomaly system makes rare, deliberately subtle
 * changes that only ever happen *out of view*: a chair that wasn't there before,
 * a doorway that closes behind you, a wall that appears where there was none.
 * The player should doubt their own memory, never catch a change happening.
 */
export class AnomalySystem {
  private chairs: THREE.Object3D[] = [];
  private chairGeoParts: { geo: THREE.BufferGeometry; mat: THREE.Material };
  private wallChanges: { axis: "E" | "N"; cx: number; cy: number }[] = [];

  private chairTimer = 12;
  private wallTimer = 30;
  private fwd = new THREE.Vector3();
  private toPoint = new THREE.Vector3();

  constructor(
    private scene: THREE.Scene,
    private gen: WorldGen,
    private chunks: ChunkManager,
    private player: Player
  ) {
    // A single shared "office chair" silhouette (low-poly, merged into a group).
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.8 });
    this.chairGeoParts = { geo: new THREE.BoxGeometry(0.5, 0.08, 0.5), mat };
  }

  /** Is a world point currently out of the player's view (behind / far)? */
  private unseen(x: number, z: number): boolean {
    this.player.getForward(this.fwd);
    this.toPoint.set(x - this.player.position.x, 0, z - this.player.position.z);
    const dist = this.toPoint.length();
    if (dist > 30) return true; // too far to notice anyway
    if (dist < 2) return false; // right on top of the player
    this.toPoint.normalize();
    return this.fwd.dot(this.toPoint) < 0.25; // outside the forward cone
  }

  private buildChair(x: number, z: number): THREE.Object3D {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(this.chairGeoParts.geo, this.chairGeoParts.mat);
    seat.position.y = 0.5;
    g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.07), this.chairGeoParts.mat);
    back.position.set(0, 0.78, -0.21);
    back.userData.ownGeo = true;
    g.add(back);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45), this.chairGeoParts.mat);
    post.position.y = 0.27;
    post.userData.ownGeo = true;
    g.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 6), this.chairGeoParts.mat);
    base.position.y = 0.04;
    base.userData.ownGeo = true;
    g.add(base);
    g.position.set(x, 0, z);
    g.rotation.y = Math.random() * Math.PI * 2;
    return g;
  }

  private randomCellCenterNear(): { x: number; z: number } | null {
    const cs = CONFIG.CELL_SIZE;
    for (let tries = 0; tries < 8; tries++) {
      const cx = Math.floor(this.player.position.x / cs) + Math.floor((Math.random() * 2 - 1) * 5);
      const cy = Math.floor(this.player.position.z / cs) + Math.floor((Math.random() * 2 - 1) * 5);
      const x = cx * cs + cs / 2;
      const z = cy * cs + cs / 2;
      // Avoid spawning inside something solid.
      if (this.gen.collidersNear(x, z, 0.6).length === 0 && this.unseen(x, z)) {
        return { x, z };
      }
    }
    return null;
  }

  update(dt: number): void {
    this.chairTimer -= dt;
    this.wallTimer -= dt;

    if (this.chairTimer <= 0) {
      this.chairTimer = 18 + Math.random() * 30;
      this.tickChairs();
    }
    if (this.wallTimer <= 0) {
      this.wallTimer = 40 + Math.random() * 60;
      this.tickWalls();
    }
  }

  private tickChairs(): void {
    // Remove an unseen chair, or add a new one — never both, never in view.
    if (this.chairs.length > 0 && Math.random() < 0.5) {
      for (let i = this.chairs.length - 1; i >= 0; i--) {
        const c = this.chairs[i];
        if (this.unseen(c.position.x, c.position.z)) {
          this.disposeChair(c);
          this.chairs.splice(i, 1);
          return;
        }
      }
    }
    if (this.chairs.length < 4) {
      const spot = this.randomCellCenterNear();
      if (spot) {
        const chair = this.buildChair(spot.x, spot.z);
        this.scene.add(chair);
        this.chairs.push(chair);
      }
    }
  }

  private tickWalls(): void {
    // Occasionally revert a previous change instead of adding a new one,
    // so the world breathes rather than slowly filling with walls.
    if (this.wallChanges.length > 2 && Math.random() < 0.5) {
      const ch = this.wallChanges.shift()!;
      if (this.unseen((ch.cx + 0.5) * CONFIG.CELL_SIZE, (ch.cy + 0.5) * CONFIG.CELL_SIZE)) {
        this.gen.setWallOverride(ch.axis, ch.cx, ch.cy, null);
        this.chunks.rebuildChunkAt(ch.cx * CONFIG.CELL_SIZE, ch.cy * CONFIG.CELL_SIZE);
      }
      return;
    }

    const cs = CONFIG.CELL_SIZE;
    for (let tries = 0; tries < 10; tries++) {
      const cx = Math.floor(this.player.position.x / cs) + Math.floor((Math.random() * 2 - 1) * 6);
      const cy = Math.floor(this.player.position.z / cs) + Math.floor((Math.random() * 2 - 1) * 6);
      const axis: "E" | "N" = Math.random() < 0.5 ? "E" : "N";
      const wx = (cx + 0.5) * cs;
      const wz = (cy + 0.5) * cs;
      if (!this.unseen(wx, wz)) continue;
      const exists = axis === "E" ? this.gen.wallEast(cx, cy) : this.gen.wallNorth(cx, cy);
      // Toggle: open a wall (doorway appears) or close a gap (wall appears).
      this.gen.setWallOverride(axis, cx, cy, !exists);
      this.wallChanges.push({ axis, cx, cy });
      this.chunks.rebuildChunkAt(wx, wz);
      return;
    }
  }

  private disposeChair(c: THREE.Object3D): void {
    c.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.userData.ownGeo && m.geometry) m.geometry.dispose();
    });
    c.removeFromParent();
  }
}
