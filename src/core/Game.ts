import * as THREE from "three";
import { Input } from "./Input";
import { TextureLibrary } from "../world/Textures";
import { WorldGen } from "../world/WorldGen";
import { ChunkManager } from "../world/ChunkManager";
import { Player } from "../player/Player";
import { LightingSystem } from "../systems/LightingSystem";
import { AudioSystem } from "../systems/AudioSystem";
import { AnomalySystem } from "../systems/AnomalySystem";
import { EntitySystem } from "../systems/EntitySystem";
import { SanitySystem } from "../systems/SanitySystem";
import { PostFX } from "../render/PostFX";
import { HUD } from "../ui/HUD";

/** Ambiguous status lines that surface occasionally, less trustworthy as sanity drops. */
const SANE_LINES = ["", "", "", "it is quiet.", "you should keep moving.", "the lights hum."];
const MAD_LINES = [
  "did you hear that?",
  "this hallway looks familiar.",
  "something moved.",
  "you are not alone.",
  "weren't you just here?",
  "keep walking. don't look back.",
];

/**
 * Top-level orchestrator: owns the renderer, the fixed set of systems, and the
 * frame loop. Wires player events to audio, sanity events to post-FX, and keeps
 * the streaming world centred on the player.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();

  private input: Input;
  private textures: TextureLibrary;
  private gen = new WorldGen();
  private chunks: ChunkManager;
  private player: Player;
  private lighting: LightingSystem;
  private audio = new AudioSystem();
  private anomalies: AnomalySystem;
  private entities: EntitySystem;
  private sanity: SanitySystem;
  private postfx: PostFX;
  private hud: HUD;

  private running = false;
  private started = false;
  private statusTimer = 8;

  constructor(root: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 60);

    this.input = new Input(this.renderer.domElement);
    this.textures = new TextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.chunks = new ChunkManager(this.scene, this.gen, this.textures);
    this.player = new Player(this.camera, this.input, this.gen);
    this.lighting = new LightingSystem(this.scene, this.chunks);
    this.sanity = new SanitySystem(this.audio);
    this.entities = new EntitySystem(this.scene, this.player, this.audio);
    this.anomalies = new AnomalySystem(this.scene, this.gen, this.chunks, this.player);
    this.postfx = new PostFX(this.renderer, this.scene, this.camera);
    this.hud = new HUD(root);

    // --- Wiring ---
    this.player.onFootstep = (sprint) => this.audio.footstep(sprint);
    this.entities.onSighting = () => this.sanity.shock(0.18);

    this.hud.onStart = () => this.begin();
    this.input.onLockChange = (locked) => {
      if (this.started && !locked) {
        this.running = false;
        this.hud.showPaused();
      }
    };

    window.addEventListener("resize", this.onResize);

    // Prime the world around spawn so the first frame is populated.
    this.chunks.update(this.player.position.x, this.player.position.z);
    this.hud.showStart();
    this.renderFrame(0); // draw one frame behind the overlay
  }

  private begin(): void {
    this.audio.start();
    this.input.requestLock();
    this.started = true;
    this.running = true;
    this.hud.hideStart();
    this.clock.getDelta(); // discard the long pre-start delta
  }

  private onResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postfx.setSize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
  };

  start(): void {
    const loop = () => {
      requestAnimationFrame(loop);
      this.frame();
    };
    loop();
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05); // clamp to avoid huge steps
    const time = this.clock.elapsedTime;

    if (this.running) {
      this.player.update(dt);
      this.chunks.update(this.player.position.x, this.player.position.z);

      const brightness = this.lighting.brightnessAt(this.player.position);
      const still = this.player.speed < 0.25;
      this.sanity.update(dt, brightness, still);
      this.audio.setSanity(this.sanity.value);

      this.lighting.update(dt, time, this.player.position);
      this.lighting.setMood(0.7 + 0.3 * this.sanity.value);
      this.anomalies.update(dt);
      this.entities.update(dt, this.sanity.value);

      this.updateStatus(dt);
      this.hud.setDebug(
        `chunks ${this.chunks.activeCount}\n` +
          `pos ${this.player.position.x.toFixed(1)}, ${this.player.position.z.toFixed(1)}\n` +
          `sanity ${(this.sanity.value * 100) | 0}%\n` +
          `bright ${(brightness * 100) | 0}%`
      );
    }

    this.renderFrame(dt, time);
  }

  private renderFrame(dt: number, time = 0): void {
    this.postfx.render(dt, time, this.sanity.value, this.sanity.pulse);
  }

  private updateStatus(dt: number): void {
    this.statusTimer -= dt;
    if (this.statusTimer > 0) return;
    this.statusTimer = 12 + Math.random() * 18;
    const mad = Math.random() > this.sanity.value;
    const line = mad
      ? MAD_LINES[(Math.random() * MAD_LINES.length) | 0]
      : SANE_LINES[(Math.random() * SANE_LINES.length) | 0];
    this.hud.setStatus(line);
    // Fade it away after a few seconds.
    setTimeout(() => this.hud.setStatus(""), 5000);
  }
}
