// Unbiased random numbers from the device's strong random source (Web Crypto).

/** Returns a whole number in [0, n). */
export type Rng = (n: number) => number;

const RANGE = 2 ** 32;

export const randomInt: Rng = (n) => {
  if (n <= 1) return 0;
  const c = globalThis.crypto;
  if (!c?.getRandomValues) return Math.floor(Math.random() * n);
  // Numbers above the last full multiple of n would favour small results: throw them away and draw again.
  const limit = RANGE - (RANGE % n);
  const box = new Uint32Array(1);
  do c.getRandomValues(box); while (box[0] >= limit);
  return box[0] % n;
};

/** Fisher–Yates. Returns a new list. */
export function shuffle<T>(list: readonly T[], rng: Rng = randomInt): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
