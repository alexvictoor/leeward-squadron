/* Perlin noise: random hills and dips that flow into one another. */
import { lerp, seeded } from '../math';

const PERM = (() => {
  const order = Array.from({ length: 256 }, (_, i) => i);
  const random = seeded(4242);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return Uint8Array.from([...order, ...order]);
})();

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

function slope(hash: number, x: number, y: number, z: number) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
}

/** Gradient noise, roughly -1 to 1, that repeats every `period` cells. */
export function perlin(x: number, y: number, z: number, period = 256): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = x - X, v = y - Y, w = z - Z;
  const a = fade(u), b = fade(v), c = fade(w);
  const cell = (n: number) => (((n % period) + period) % period) & 255;
  const x0 = cell(X), x1 = cell(X + 1), y0 = cell(Y), y1 = cell(Y + 1), z0 = cell(Z), z1 = cell(Z + 1);
  const corner = (i: number, j: number, k: number, p: number, q: number, r: number) =>
    slope(PERM[PERM[PERM[i] + j] + k], p, q, r);
  const near = lerp(
    lerp(corner(x0, y0, z0, u, v, w), corner(x1, y0, z0, u - 1, v, w), a),
    lerp(corner(x0, y1, z0, u, v - 1, w), corner(x1, y1, z0, u - 1, v - 1, w), a),
    b,
  );
  const far = lerp(
    lerp(corner(x0, y0, z1, u, v, w - 1), corner(x1, y0, z1, u - 1, v, w - 1), a),
    lerp(corner(x0, y1, z1, u, v - 1, w - 1), corner(x1, y1, z1, u - 1, v - 1, w - 1), a),
    b,
  );
  return lerp(near, far, c);
}
