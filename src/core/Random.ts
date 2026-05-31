/**
 * Deterministic randomness. Everything in the world derives from integer
 * coordinates + the world seed, so the same place always generates the same way.
 */

/** Fast 32-bit integer hash (based on a mix from Thomas Wang / xxhash-lite). */
export function hashInt(...nums: number[]): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < nums.length; i++) {
    // Mix each number's bits in.
    let n = nums[i] | 0;
    h ^= n;
    h = Math.imul(h, 16777619);
    n = (n >>> 15) ^ (n << 17);
    h ^= n;
    h = Math.imul(h, 2246822519);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Deterministic float in [0,1) from a set of integer coordinates. */
export function hashFloat(...nums: number[]): number {
  return hashInt(...nums) / 4294967296;
}

/** mulberry32 — a tiny, fast seeded PRNG for stateful streams. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small convenience RNG wrapper. */
export class RNG {
  private next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  float(): number {
    return this.next();
  }
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}
