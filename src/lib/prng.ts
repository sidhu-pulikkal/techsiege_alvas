/**
 * Deterministic seeded pseudo-random utilities using mulberry32.
 * Pure TypeScript with zero side effects so simulations and Monte Carlo
 * forecasts replay identically from the same seed.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStringToSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Box-Muller standard normal N(mean, stdDev) using a deterministic PRNG.
 */
export function sampleNormal(
  rng: () => number,
  mean = 0,
  stdDev = 1
): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * stdDev;
}

/**
 * Lognormal sample exp(mu + sigma * Z).
 */
export function sampleLognormal(
  rng: () => number,
  mu = 0,
  sigma = 0.15
): number {
  return Math.exp(sampleNormal(rng, mu, sigma));
}
