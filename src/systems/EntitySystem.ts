import * as THREE from "three";
import { CONFIG } from "../core/Config";
import { Player } from "../player/Player";
import { AudioSystem } from "./AudioSystem";

type Mode = "silhouette" | "crossing" | "underlight";

/**
 * Entities are almost never present. When one does appear it is far away, dim,
 * and gone the moment you close the distance or look directly away. There are no
 * jump scares and no chases — only the lingering question of whether you saw it.
 */
export class EntitySystem {
  private mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private active = false;
  private mode: Mode = "silhouette";
  private spawnTimer: number;
  private life = 0;
  private maxLife = 0;
  private crossDir = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private toEnt = new THREE.Vector3();

  /** Notified when the player clearly registers an entity (drains sanity). */
  onSighting: (() => void) | null = null;

  constructor(
    scene: THREE.Scene,
    private player: Player,
    private audio: AudioSystem
  ) {
    // A flat, dark, faceless humanoid billboard — reads as a silhouette.
    const geo = new THREE.PlaneGeometry(0.7, 1.85);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0x05050a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);

    // First possible sighting is a long way out.
    this.spawnTimer = 90 + Math.random() * 180;
  }

  /** sanity01: lower sanity slightly increases (still rare) sighting odds. */
  update(dt: number, sanity01: number): void {
    if (!this.active) {
      this.spawnTimer -= dt * (1 + (1 - sanity01) * 1.5);
      if (this.spawnTimer <= 0) this.spawn();
      return;
    }
    this.life += dt;

    // Always face the player (billboard), upright.
    this.mesh.lookAt(this.player.camera.position.x, this.mesh.position.y, this.player.camera.position.z);

    // Distance & view checks.
    this.toEnt.set(
      this.mesh.position.x - this.player.position.x,
      0,
      this.mesh.position.z - this.player.position.z
    );
    const dist = this.toEnt.length();
    this.player.getForward(this.fwd);
    const facing = dist > 0.001 ? this.fwd.dot(this.toEnt.clone().normalize()) : 0;
    const looking = facing > 0.6;

    if (this.mode === "crossing") {
      // Walk across a far corridor, then vanish.
      this.mesh.position.addScaledVector(this.crossDir, dt * 1.6);
    }

    // Vanish if approached, looked away from for long, or life expired.
    const lookedAway = !looking && this.life > 0.6;
    if (dist < 6 || lookedAway || this.life > this.maxLife) {
      this.despawn(dist < 6 && looking);
      return;
    }

    // Fade in over the first second, hold dim.
    const fadeIn = Math.min(1, this.life / 1.0);
    const targetOpacity = (this.mode === "underlight" ? 0.85 : 0.7) * fadeIn;
    this.mat.opacity += (targetOpacity - this.mat.opacity) * Math.min(1, dt * 4);

    // Count it as a "sighting" once it's clearly in view for a moment.
    if (looking && this.life > 0.8 && !this.mesh.userData.counted) {
      this.mesh.userData.counted = true;
      this.onSighting?.();
      if (Math.random() < 0.5) this.audio.hallucination();
    }
  }

  private spawn(): void {
    this.mode = (["silhouette", "crossing", "underlight"] as Mode[])[Math.floor(Math.random() * 3)];
    this.active = true;
    this.life = 0;
    this.maxLife = 3 + Math.random() * 4;
    this.mesh.userData.counted = false;
    this.mat.opacity = 0;
    this.mesh.visible = true;

    // Place far ahead of the player, roughly within their view cone.
    this.player.getForward(this.fwd);
    const baseAngle = Math.atan2(this.fwd.x, this.fwd.z);
    const spread = (Math.random() * 2 - 1) * 0.5;
    const angle = baseAngle + spread;
    const dist = 16 + Math.random() * 10;
    const x = this.player.position.x + Math.sin(angle) * dist;
    const z = this.player.position.z + Math.cos(angle) * dist;
    this.mesh.position.set(x, CONFIG.WALL_HEIGHT * 0.5 - 0.1, z);

    if (this.mode === "crossing") {
      // Move perpendicular to the player's view, crossing the corridor.
      this.crossDir.set(this.fwd.z, 0, -this.fwd.x).normalize();
      if (Math.random() < 0.5) this.crossDir.multiplyScalar(-1);
      this.maxLife = 2 + Math.random() * 2;
    }
  }

  private despawn(_seen: boolean): void {
    this.active = false;
    this.mesh.visible = false;
    this.mat.opacity = 0;
    // Long, variable gap until the next possible appearance.
    this.spawnTimer = 80 + Math.random() * 220;
  }
}
