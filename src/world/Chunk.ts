import * as THREE from "three";
import { CONFIG, CHUNK_SIZE } from "../core/Config";
import { WorldGen } from "./WorldGen";

export interface ChunkSharedAssets {
  boxGeo: THREE.BoxGeometry;
  panelGeo: THREE.PlaneGeometry;
  wallMat: THREE.Material;
  pillarMat: THREE.Material;
  floorMat: THREE.Material;
  ceilingMat: THREE.Material;
  panelMat: THREE.Material;
}

export interface LightSpot {
  x: number;
  z: number;
}

const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _downQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const _idQ = new THREE.Quaternion();

/**
 * One 20x20m tile of the world. Builds all of its geometry on construction from
 * the deterministic WorldGen and tears it down on dispose. Walls, pillars and
 * light panels use InstancedMesh; floor/ceiling are single quads with
 * world-aligned UVs so textures tile seamlessly across chunk borders.
 */
export class Chunk {
  group = new THREE.Group();
  lightSpots: LightSpot[] = [];

  constructor(
    public readonly cx: number, // chunk coords
    public readonly cy: number,
    gen: WorldGen,
    assets: ChunkSharedAssets
  ) {
    const cells = CONFIG.CHUNK_CELLS;
    const cs = CONFIG.CELL_SIZE;
    const H = CONFIG.WALL_HEIGHT;
    const t = CONFIG.WALL_THICKNESS;
    const cell0x = cx * cells;
    const cell0y = cy * cells;
    const originX = cell0x * cs;
    const originZ = cell0y * cs;

    this.group.position.set(0, 0, 0);

    // --- Floor & ceiling quads (world-aligned UVs) ---
    this.group.add(this.makeQuad(assets.floorMat, originX, 0, originZ, false));
    this.group.add(this.makeQuad(assets.ceilingMat, originX, H, originZ, true));

    // --- Gather instance transforms ---
    const wallMatrices: THREE.Matrix4[] = [];
    const pillarMatrices: THREE.Matrix4[] = [];
    const panelMatrices: THREE.Matrix4[] = [];

    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        const gx = cell0x + i;
        const gy = cell0y + j;

        if (gen.wallEast(gx, gy)) {
          _pos.set((gx + 1) * cs, H / 2, gy * cs + cs / 2);
          _scl.set(t, H, cs);
          wallMatrices.push(_m.compose(_pos, _idQ, _scl).clone());
        }
        if (gen.wallNorth(gx, gy)) {
          _pos.set(gx * cs + cs / 2, H / 2, (gy + 1) * cs);
          _scl.set(cs, H, t);
          wallMatrices.push(_m.compose(_pos, _idQ, _scl).clone());
        }
        if (gen.pillarAt(gx, gy)) {
          _pos.set(gx * cs, H / 2, gy * cs);
          _scl.set(CONFIG.PILLAR_SIZE, H, CONFIG.PILLAR_SIZE);
          pillarMatrices.push(_m.compose(_pos, _idQ, _scl).clone());
        }
        if (gen.lightAt(gx, gy) && !gen.lightDead(gx, gy)) {
          const lx = gx * cs + cs / 2;
          const lz = gy * cs + cs / 2;
          this.lightSpots.push({ x: lx, z: lz });
          _pos.set(lx, H - 0.03, lz);
          _scl.set(2.0, 2.0, 1);
          panelMatrices.push(_m.compose(_pos, _downQ, _scl).clone());
        }
      }
    }

    this.addInstanced(assets.boxGeo, assets.wallMat, wallMatrices);
    this.addInstanced(assets.boxGeo, assets.pillarMat, pillarMatrices);
    this.addInstanced(assets.panelGeo, assets.panelMat, panelMatrices);
  }

  private makeQuad(mat: THREE.Material, ox: number, y: number, oz: number, ceiling: boolean): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, 1, 1);
    // Lay flat. Floor faces up; ceiling faces down.
    geo.rotateX(ceiling ? Math.PI / 2 : -Math.PI / 2);
    // World-aligned UVs so tiling is continuous between chunks.
    const cs = CONFIG.CELL_SIZE;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const wx = ox + pos.getX(v) + CHUNK_SIZE / 2;
      const wz = oz + pos.getZ(v) + CHUNK_SIZE / 2;
      uv.setXY(v, wx / cs, wz / cs);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(ox + CHUNK_SIZE / 2, y, oz + CHUNK_SIZE / 2);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.userData.ownGeo = true; // chunk owns this geometry; dispose on unload
    return mesh;
  }

  private addInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]) {
    if (mats.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false; // chunk is already culled by distance
    this.group.add(inst);
  }

  dispose() {
    this.group.traverse((o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh;
      // Only dispose per-chunk geometry (the floor/ceiling quads we built).
      // Shared geometries/materials and instance buffers are reused elsewhere.
      if (mesh.userData.ownGeo && mesh.geometry) mesh.geometry.dispose();
      const inst = o as THREE.InstancedMesh;
      if (inst.isInstancedMesh) inst.dispose();
    });
    this.group.removeFromParent();
    this.group.clear();
  }
}
