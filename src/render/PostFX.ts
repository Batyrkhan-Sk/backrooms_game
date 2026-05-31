import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

/**
 * A single full-screen pass adding the degraded, anxious look:
 *  - animated film grain + scanline (PS1-era / VHS feel)
 *  - vignette that tightens as sanity drops
 *  - chromatic aberration + gentle warp driven by sanity / "pulse" events
 */
const SanityShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uSanity: { value: 1 }, // 1 sane -> 0 gone
    uPulse: { value: 0 }, // transient spikes (sighting/hallucination)
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSanity;
    uniform float uPulse;
    uniform vec2 uResolution;

    float rand(vec2 co){
      return fract(sin(dot(co.xy, vec2(12.9898,78.233))) * 43758.5453);
    }

    void main() {
      float insanity = (1.0 - uSanity) + uPulse;
      vec2 uv = vUv;

      // Subtle breathing warp that grows with insanity.
      float warp = (0.004 + 0.02 * insanity);
      uv.x += sin(uv.y * 14.0 + uTime * 1.3) * warp * 0.5;
      uv.y += cos(uv.x * 11.0 + uTime * 1.1) * warp * 0.5;

      // Chromatic aberration toward the edges.
      vec2 dir = uv - 0.5;
      float ca = (0.0015 + 0.012 * insanity) * (0.4 + dot(dir, dir) * 2.0);
      float r = texture2D(tDiffuse, uv + dir * ca).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dir * ca).b;
      vec3 col = vec3(r, g, b);

      // Animated film grain.
      float grain = rand(vUv * uResolution * 0.5 + fract(uTime)) - 0.5;
      col += grain * (0.06 + 0.12 * insanity);

      // Rolling scanline.
      float scan = sin(vUv.y * uResolution.y * 1.2 + uTime * 6.0) * 0.02;
      col -= scan;

      // Vignette tightening with insanity.
      float vig = smoothstep(0.9, 0.25 - 0.15 * insanity, length(dir));
      col *= mix(1.0, vig, 0.85);

      // Desaturate slightly as sanity falls.
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma), insanity * 0.4);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostFX {
  composer: EffectComposer;
  private pass: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.pass = new ShaderPass(SanityShader);
    this.pass.renderToScreen = true;
    this.composer.addPass(this.pass);
    this.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  }

  setSize(w: number, h: number, pr: number): void {
    this.composer.setSize(w, h);
    this.pass.uniforms.uResolution.value.set(w * pr, h * pr);
  }

  render(dt: number, time: number, sanity01: number, pulse: number): void {
    this.pass.uniforms.uTime.value = time;
    this.pass.uniforms.uSanity.value = sanity01;
    this.pass.uniforms.uPulse.value = pulse;
    void dt;
    this.composer.render();
  }
}
