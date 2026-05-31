import * as THREE from "three";

/**
 * All surfaces are textured with procedurally drawn canvases so the project has
 * zero binary asset dependencies. Everything keeps the grimy, fluorescent
 * Level 0 palette: mono-yellow wallpaper, damp beige carpet, water-stained tiles.
 */

function makeCanvas(size = 256): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  return { c, ctx };
}

/** Add monochrome grain to give the PS1-era, degraded look. */
function addNoise(ctx: CanvasRenderingContext2D, size: number, amount: number, alpha = 0.06) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
    d[i + 3] = Math.min(255, d[i + 3] + alpha * 255 * Math.random());
  }
  ctx.putImageData(img, 0, 0);
}

function finalize(c: HTMLCanvasElement, repeat: number, aniso: number): THREE.Texture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = aniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TextureLibrary {
  wallpaper: THREE.Texture;
  carpet: THREE.Texture;
  ceiling: THREE.Texture;
  lightPanel: THREE.Texture;

  constructor(maxAniso: number) {
    this.wallpaper = this.makeWallpaper(maxAniso);
    this.carpet = this.makeCarpet(maxAniso);
    this.ceiling = this.makeCeiling(maxAniso);
    this.lightPanel = this.makeLightPanel();
  }

  private makeWallpaper(aniso: number): THREE.Texture {
    const size = 256;
    const { c, ctx } = makeCanvas(size);
    // Base mustard yellow.
    ctx.fillStyle = "#c9b458";
    ctx.fillRect(0, 0, size, size);
    // Vertical faded stripes typical of old office wallpaper.
    for (let x = 0; x < size; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? "rgba(180,160,70,0.35)" : "rgba(210,190,90,0.25)";
      ctx.fillRect(x, 0, 8, size);
    }
    // Subtle horizontal seam / wainscot line.
    ctx.fillStyle = "rgba(120,100,40,0.4)";
    ctx.fillRect(0, size - 24, size, 3);
    // Damp blotches.
    for (let i = 0; i < 14; i++) {
      const r = 6 + Math.random() * 26;
      const g = ctx.createRadialGradient(
        Math.random() * size,
        Math.random() * size,
        0,
        Math.random() * size,
        Math.random() * size,
        r
      );
      g.addColorStop(0, "rgba(110,95,40,0.18)");
      g.addColorStop(1, "rgba(110,95,40,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    addNoise(ctx, size, 28);
    return finalize(c, 1, aniso);
  }

  private makeCarpet(aniso: number): THREE.Texture {
    const size = 256;
    const { c, ctx } = makeCanvas(size);
    ctx.fillStyle = "#9b8b53";
    ctx.fillRect(0, 0, size, size);
    // Speckled low-pile carpet fibres.
    for (let i = 0; i < 9000; i++) {
      const v = 60 + Math.random() * 90;
      ctx.fillStyle = `rgba(${v + 40},${v + 30},${v - 10},0.5)`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 1.4, 1.4);
    }
    // Old stains.
    for (let i = 0; i < 8; i++) {
      const r = 10 + Math.random() * 30;
      const g = ctx.createRadialGradient(
        Math.random() * size,
        Math.random() * size,
        0,
        Math.random() * size,
        Math.random() * size,
        r
      );
      g.addColorStop(0, "rgba(70,60,30,0.25)");
      g.addColorStop(1, "rgba(70,60,30,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    addNoise(ctx, size, 22);
    return finalize(c, 1, aniso);
  }

  private makeCeiling(aniso: number): THREE.Texture {
    const size = 256;
    const { c, ctx } = makeCanvas(size);
    // Off-white drop-ceiling tile.
    ctx.fillStyle = "#d8d2bc";
    ctx.fillRect(0, 0, size, size);
    // Tile grid (one acoustic tile per texture cell).
    ctx.strokeStyle = "rgba(90,85,70,0.55)";
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    // Pinhole stipple of the perforated tiles.
    ctx.fillStyle = "rgba(120,115,100,0.4)";
    for (let i = 0; i < 1200; i++) {
      ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
    }
    // Yellowed water stain.
    const g = ctx.createRadialGradient(size * 0.7, size * 0.3, 0, size * 0.7, size * 0.3, 60);
    g.addColorStop(0, "rgba(150,120,40,0.3)");
    g.addColorStop(1, "rgba(150,120,40,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addNoise(ctx, size, 14);
    return finalize(c, 1, aniso);
  }

  private makeLightPanel(): THREE.Texture {
    const size = 128;
    const { c, ctx } = makeCanvas(size);
    ctx.fillStyle = "#fffdf0";
    ctx.fillRect(0, 0, size, size);
    // Diffuser frame.
    ctx.strokeStyle = "rgba(180,175,150,0.9)";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    // Two fluorescent tubes.
    ctx.fillStyle = "rgba(255,255,245,1)";
    ctx.fillRect(size * 0.32, 10, 6, size - 20);
    ctx.fillRect(size * 0.62, 10, 6, size - 20);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  dispose() {
    this.wallpaper.dispose();
    this.carpet.dispose();
    this.ceiling.dispose();
    this.lightPanel.dispose();
  }
}
