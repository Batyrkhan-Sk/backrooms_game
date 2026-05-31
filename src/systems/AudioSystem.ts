/**
 * Fully synthesised soundscape (no audio files). Three layers:
 *  - Constant ambience: fluorescent buzz + HVAC hum + electrical hiss.
 *  - Occasional events: footsteps, knocks, distant scrapes, metallic impacts.
 *  - Rare events: whispers, breathing — these scale up as sanity drops and are
 *    deliberately ambiguous (you can't tell hallucination from reality).
 *
 * Must be created/resumed from a user gesture (browser autoplay policy).
 */
export class AudioSystem {
  ctx: AudioContext;
  private master: GainNode;
  private started = false;

  // scheduling timers (seconds until next event)
  private occasionalTimer = 6;
  private rareTimer = 40;
  private sanity01 = 1; // 1 = sane, 0 = gone

  private noiseBuffer: AudioBuffer;

  constructor() {
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoiseBuffer(2.0);
  }

  /** Call from a click/keypress to satisfy autoplay rules. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this.buildAmbience();
    // Fade ambience in.
    this.master.gain.setTargetAtTime(0.9, this.ctx.now(), 2.0);
  }

  setSanity(s01: number): void {
    this.sanity01 = Math.max(0, Math.min(1, s01));
  }

  // ---- Ambience ---------------------------------------------------------

  private buildAmbience(): void {
    const t = this.ctx.currentTime;

    // Fluorescent buzz: 120 Hz saw through a bandpass, gently amplitude-modulated.
    const buzz = this.ctx.createOscillator();
    buzz.type = "sawtooth";
    buzz.frequency.value = 120;
    const buzzBP = this.ctx.createBiquadFilter();
    buzzBP.type = "bandpass";
    buzzBP.frequency.value = 1400;
    buzzBP.Q.value = 6;
    const buzzGain = this.ctx.createGain();
    buzzGain.gain.value = 0.018;
    const buzzLFO = this.ctx.createOscillator();
    buzzLFO.frequency.value = 0.7;
    const buzzLFOGain = this.ctx.createGain();
    buzzLFOGain.gain.value = 0.01;
    buzzLFO.connect(buzzLFOGain).connect(buzzGain.gain);
    buzz.connect(buzzBP).connect(buzzGain).connect(this.master);
    buzz.start(t);
    buzzLFO.start(t);

    // HVAC hum: low sine + filtered noise rumble.
    const hum = this.ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = 58;
    const humGain = this.ctx.createGain();
    humGain.gain.value = 0.05;
    hum.connect(humGain).connect(this.master);
    hum.start(t);

    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.noiseBuffer;
    rumble.loop = true;
    const rumbleLP = this.ctx.createBiquadFilter();
    rumbleLP.type = "lowpass";
    rumbleLP.frequency.value = 220;
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.value = 0.06;
    rumble.connect(rumbleLP).connect(rumbleGain).connect(this.master);
    rumble.start(t);

    // Faint electrical hiss.
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    hiss.loop = true;
    const hissHP = this.ctx.createBiquadFilter();
    hissHP.type = "highpass";
    hissHP.frequency.value = 6000;
    const hissGain = this.ctx.createGain();
    hissGain.gain.value = 0.012;
    hiss.connect(hissHP).connect(hissGain).connect(this.master);
    hiss.start(t);
  }

  // ---- Scheduler --------------------------------------------------------

  update(dt: number): void {
    if (!this.started) return;
    this.occasionalTimer -= dt;
    this.rareTimer -= dt;

    if (this.occasionalTimer <= 0) {
      this.occasionalTimer = 7 + Math.random() * 16;
      this.playOccasional();
    }
    if (this.rareTimer <= 0) {
      // Lower sanity -> rare sounds come much more often.
      const base = 35 + Math.random() * 70;
      this.rareTimer = base * (0.3 + 0.7 * this.sanity01);
      this.playRare();
    }
  }

  private playOccasional(): void {
    const r = Math.random();
    if (r < 0.4) this.knock();
    else if (r < 0.7) this.scrape();
    else this.metallic();
  }

  private playRare(): void {
    const r = Math.random();
    if (r < 0.45) this.whisper();
    else if (r < 0.8) this.breath();
    else this.distantVoice();
  }

  // ---- One-shot SFX (all synthesised, randomly panned for 3D feel) -------

  footstep(sprinting: boolean): void {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    const g = this.ctx.createGain();
    const vol = sprinting ? 0.09 : 0.06;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.14);
  }

  private panNode(pan: number): StereoPannerNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  }

  private knock(): void {
    const t = this.ctx.currentTime;
    const count = 1 + (Math.random() < 0.5 ? 1 : 0);
    const pan = (Math.random() * 2 - 1) * 0.9;
    for (let i = 0; i < count; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 90 + Math.random() * 40;
      const g = this.ctx.createGain();
      const at = t + i * 0.22;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.16, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      osc.connect(g).connect(this.panNode(pan)).connect(this.master);
      osc.start(at);
      osc.stop(at + 0.2);
    }
  }

  private scrape(): void {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 800;
    bp.Q.value = 2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.6);
    src.connect(bp).connect(g).connect(this.panNode(Math.random() * 2 - 1)).connect(this.master);
    src.start(t);
    src.stop(t + 1.7);
  }

  private metallic(): void {
    const t = this.ctx.currentTime;
    const pan = Math.random() * 2 - 1;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = 600 + Math.random() * 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.05 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 + i * 0.1);
      osc.connect(g).connect(this.panNode(pan)).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.7);
    }
  }

  private whisper(): void {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800;
    bp.Q.value = 8;
    // Wobble the formant to imply syllables.
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 5 + Math.random() * 4;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 600;
    lfo.connect(lfoGain).connect(bp.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + 2.2);
    src.connect(bp).connect(g).connect(this.panNode(Math.random() * 2 - 1)).connect(this.master);
    src.start(t);
    lfo.start(t);
    src.stop(t + 2.3);
    lfo.stop(t + 2.3);
  }

  private breath(): void {
    const t = this.ctx.currentTime;
    const pan = Math.random() * 2 - 1;
    for (let i = 0; i < 2; i++) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1200;
      const g = this.ctx.createGain();
      const at = t + i * 1.1;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.05, at + 0.25);
      g.gain.linearRampToValueAtTime(0.0001, at + 0.9);
      src.connect(lp).connect(g).connect(this.panNode(pan)).connect(this.master);
      src.start(at);
      src.stop(at + 1.0);
    }
  }

  private distantVoice(): void {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.linearRampToValueAtTime(140, t + 0.8);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 700;
    bp.Q.value = 5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.2);
    osc.connect(bp).connect(g).connect(this.panNode(Math.random() * 2 - 1)).connect(this.master);
    osc.start(t);
    osc.stop(t + 1.3);
  }

  /** Trigger a guaranteed nearby unsettling sound (used by sanity spikes). */
  hallucination(): void {
    if (!this.started) return;
    if (Math.random() < 0.5) this.whisper();
    else this.breath();
  }

  private makeNoiseBuffer(seconds: number): AudioBuffer {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
}

// Small helper so we can call ctx.now() succinctly.
declare global {
  interface AudioContext {
    now(): number;
  }
}
AudioContext.prototype.now = function (this: AudioContext) {
  return this.currentTime;
};
