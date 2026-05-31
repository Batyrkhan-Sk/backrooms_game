import { AudioSystem } from "./AudioSystem";

/**
 * Sanity slowly erodes the longer the player is lost. It drains faster in the
 * dark and recovers a little while standing still under a bright light (a
 * fragile sense of safety). Low sanity feeds the post-FX, the audio, and
 * triggers hallucination "pulses" — false sounds, brief visual distortions —
 * so the player can never be sure what is real.
 */
export class SanitySystem {
  /** 0..1, starts fully sane. */
  value = 1;
  /** Transient distortion spike, decays each frame. */
  pulse = 0;

  private hallucinationTimer = 30;

  constructor(private audio: AudioSystem) {}

  /** Big discrete hit, e.g. from clearly seeing an entity. */
  shock(amount: number): void {
    this.value = Math.max(0, this.value - amount);
    this.pulse = Math.min(1.2, this.pulse + 0.6);
  }

  update(dt: number, brightness: number, standingStill: boolean): void {
    // Baseline slow drain.
    let drain = 0.0025;
    // Darkness accelerates the erosion.
    drain += (1 - brightness) * 0.012;
    this.value -= drain * dt;

    // A still moment in good light claws a little back.
    if (standingStill && brightness > 0.6) {
      this.value += 0.01 * dt;
    }
    this.value = Math.max(0, Math.min(1, this.value));

    // Decay the transient pulse.
    this.pulse = Math.max(0, this.pulse - dt * 0.8);

    // Hallucinations: more frequent as sanity falls. These are "is it real?"
    // moments — a sound, a flicker of distortion — with no actual threat.
    this.hallucinationTimer -= dt;
    if (this.hallucinationTimer <= 0) {
      const sane = this.value;
      this.hallucinationTimer = (20 + Math.random() * 40) * (0.25 + 0.75 * sane);
      if (Math.random() < 1 - sane) {
        this.pulse = Math.min(1.2, this.pulse + 0.4 + (1 - sane) * 0.4);
        if (Math.random() < 0.6) this.audio.hallucination();
      }
    }
  }
}
