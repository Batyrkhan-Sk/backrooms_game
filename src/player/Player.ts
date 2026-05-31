import * as THREE from "three";
import { CONFIG } from "../core/Config";
import { Input } from "../core/Input";
import { WorldGen } from "../world/WorldGen";

const LOOK_SENSITIVITY = 0.0022;
const MAX_PITCH = Math.PI / 2 - 0.05;

/**
 * First-person controller: WASD movement, mouse look, sprint, crouch, with
 * circle-vs-AABB collision against the deterministic world. Emits footstep
 * callbacks so the audio system can react to actual locomotion.
 */
export class Player {
  yaw = 0;
  pitch = 0;
  position = new THREE.Vector3(CONFIG.CELL_SIZE, CONFIG.EYE_HEIGHT, CONFIG.CELL_SIZE);
  velocity = new THREE.Vector3();
  height = CONFIG.EYE_HEIGHT;
  isCrouching = false;
  isSprinting = false;
  isMoving = false;
  speed = 0;

  private bobPhase = 0;
  private stepAccumulator = 0;

  onFootstep: ((sprinting: boolean) => void) | null = null;

  constructor(
    public camera: THREE.PerspectiveCamera,
    private input: Input,
    private gen: WorldGen
  ) {}

  update(dt: number): void {
    this.applyLook();
    this.applyMovement(dt);
    this.updateCameraTransform(dt);
  }

  private applyLook(): void {
    const { dx, dy } = this.input.consumeMouse();
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch -= dy * LOOK_SENSITIVITY;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch));
  }

  private applyMovement(dt: number): void {
    // Desired direction in local space.
    let fwd = 0;
    let strafe = 0;
    if (this.input.isDown("KeyW")) fwd += 1;
    if (this.input.isDown("KeyS")) fwd -= 1;
    if (this.input.isDown("KeyD")) strafe += 1;
    if (this.input.isDown("KeyA")) strafe -= 1;

    this.isCrouching = this.input.isDown("KeyC") || this.input.isDown("ControlLeft");
    this.isSprinting =
      (this.input.isDown("ShiftLeft") || this.input.isDown("ShiftRight")) &&
      !this.isCrouching &&
      fwd > 0;

    const len = Math.hypot(fwd, strafe);
    if (len > 0) {
      fwd /= len;
      strafe /= len;
    }

    let target: number = CONFIG.WALK_SPEED;
    if (this.isCrouching) target = CONFIG.CROUCH_SPEED;
    else if (this.isSprinting) target = CONFIG.SPRINT_SPEED;

    // World-space desired velocity (XZ only).
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // forward is -Z in three.js camera space.
    const dirX = -sin * fwd + cos * strafe;
    const dirZ = -cos * fwd - sin * strafe;

    const desiredX = dirX * target;
    const desiredZ = dirZ * target;

    // Smooth acceleration toward desired velocity.
    const a = CONFIG.ACCEL * dt;
    this.velocity.x += (desiredX - this.velocity.x) * Math.min(1, a);
    this.velocity.z += (desiredZ - this.velocity.z) * Math.min(1, a);

    // Integrate with axis-separated collision so we slide along walls.
    this.moveAxis("x", this.velocity.x * dt);
    this.moveAxis("z", this.velocity.z * dt);

    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.isMoving = len > 0 && this.speed > 0.3;

    // Footstep cadence driven by actual speed.
    if (this.isMoving) {
      const strideHz = this.isSprinting ? 2.6 : this.isCrouching ? 1.1 : 1.8;
      this.stepAccumulator += dt * strideHz;
      if (this.stepAccumulator >= 1) {
        this.stepAccumulator -= 1;
        this.onFootstep?.(this.isSprinting);
      }
      this.bobPhase += dt * strideHz * Math.PI * 2;
    } else {
      this.stepAccumulator = 0.5; // ready to step immediately on next move
    }
  }

  /** Move along a single axis, resolving collisions against nearby AABBs. */
  private moveAxis(axis: "x" | "z", delta: number): void {
    if (delta === 0) return;
    const r = CONFIG.PLAYER_RADIUS;
    const p = this.position;
    if (axis === "x") p.x += delta;
    else p.z += delta;

    const colliders = this.gen.collidersNear(p.x, p.z, r + 0.5);
    for (const c of colliders) {
      // Closest point on AABB to player centre.
      const cxp = Math.max(c.minX, Math.min(p.x, c.maxX));
      const czp = Math.max(c.minZ, Math.min(p.z, c.maxZ));
      const ddx = p.x - cxp;
      const ddz = p.z - czp;
      const distSq = ddx * ddx + ddz * ddz;
      if (distSq < r * r) {
        // Push out along the axis we just moved on.
        if (axis === "x") {
          if (delta > 0) p.x = c.minX - r;
          else p.x = c.maxX + r;
          this.velocity.x = 0;
        } else {
          if (delta > 0) p.z = c.minZ - r;
          else p.z = c.maxZ + r;
          this.velocity.z = 0;
        }
      }
    }
  }

  private updateCameraTransform(dt: number): void {
    // Smoothly approach crouch/stand eye height.
    const targetH = this.isCrouching ? CONFIG.CROUCH_HEIGHT : CONFIG.EYE_HEIGHT;
    this.height += (targetH - this.height) * Math.min(1, 10 * dt);

    // Subtle head bob while walking.
    const bobAmt = this.isMoving ? (this.isSprinting ? 0.06 : 0.035) : 0;
    const bobY = Math.sin(this.bobPhase) * bobAmt;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmt * 0.5;

    this.camera.position.set(this.position.x, this.position.y - (CONFIG.EYE_HEIGHT - this.height) + bobY, this.position.z);

    // Apply yaw then pitch (FPS order) plus a tiny bob roll.
    const e = new THREE.Euler(this.pitch, this.yaw, bobX * 0.4, "YXZ");
    this.camera.quaternion.setFromEuler(e);
  }

  /** Direction the player is facing on the XZ plane. */
  getForward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }
}
