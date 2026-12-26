/* Seeded noise, and the textures and island height maps built from it at start-up. */
import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const PERM = (() => {
  const p = Array.from({length: 256}, (_, i) => i), r = rng(4242);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  return Uint8Array.from([...p, ...p]);
})();
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };

/* Perlin gradient noise that repeats every `per` cells */
export function perlin(x, y, z, per = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, a = fade(u), b = fade(v), c = fade(w);
  const m = n => ((n % per) + per) % per & 255;
  const x0 = m(X), x1 = m(X + 1), y0 = m(Y), y1 = m(Y + 1), z0 = m(Z), z1 = m(Z + 1);
  const g = (i, j, k, p, q, r) => grad(PERM[PERM[PERM[i] + j] + k], p, q, r);
  return lerp(
    lerp(lerp(g(x0, y0, z0, u, v, w), g(x1, y0, z0, u - 1, v, w), a), lerp(g(x0, y1, z0, u, v - 1, w), g(x1, y1, z0, u - 1, v - 1, w), a), b),
    lerp(lerp(g(x0, y0, z1, u, v, w - 1), g(x1, y0, z1, u - 1, v, w - 1), a), lerp(g(x0, y1, z1, u, v - 1, w - 1), g(x1, y1, z1, u - 1, v - 1, w - 1), a), b), c);
}
export const fbm = (x, y, z, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * perlin(x, y, z); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; z += 7.1; a *= .5; } return s; };
export const ridged = (x, y, z, o = 5) => { let s = 0, a = .5, p = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(perlin(x, y, z)) * 1.9; n *= n; s += a * n * p; p = clamp(n * 1.3, 0, 1); x = x * 2.07 + 3.1; y = y * 2.07 + 9.2; z += 1.7; a *= .5; } return s; };

function finish(t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

/* Sea surface: a sum of wind-aligned waves that tiles. Red and green hold the slope, blue the height */
export function waveTexture(N = 256) {
  const r = rng(77), W = [];
  for (let i = 0; i < 46; i++) {
    const k = 2 + Math.pow(r(), 1.7) * 26, a = (r() + r() + r() - 1.5) * 1.5 + 1.1, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), l = Math.hypot(kx, ky);
    if (l) W.push([kx, ky, r() * 6.283, Math.pow(l, -1.25)]);
  }
  const f = new Float32Array(N * N * 3); let ms = 0, mh = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let h = 0, sx = 0, sy = 0;
    for (const [kx, ky, p, A] of W) { const q = (kx * i + ky * j) / N * 6.28318 + p, s = Math.sin(q), c = Math.cos(q); h += A * (1 - Math.abs(s)) * 1.2 - A * .43; const d = -Math.sign(s) * c * A * 1.2; sx += d * kx; sy += d * ky; }
    const o = (j * N + i) * 3; f[o] = sx; f[o + 1] = sy; f[o + 2] = h; ms = Math.max(ms, Math.abs(sx), Math.abs(sy)); mh = Math.max(mh, Math.abs(h));
  }
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = 127.5 + f[i * 3] / ms * 127; d[i * 4 + 1] = 127.5 + f[i * 3 + 1] / ms * 127; d[i * 4 + 2] = 127.5 + f[i * 3 + 2] / mh * 127; d[i * 4 + 3] = 255; }
  const t = finish(new THREE.DataTexture(d, N, N)); t.anisotropy = 4; return t;
}

/* Four independent tiling fractal noises, one per channel */
export function noiseTexture(N = 256) {
  const d = new Uint8Array(N * N * 4), amp = [[4, 5], [6, 5], [16, 3], [32, 2]];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let c = 0; c < 4; c++) {
    let [f, o] = amp[c], s = 0, a = .55;
    for (let k = 0; k < o; k++) { s += a * perlin(i / N * f, j / N * f, c * 9.3 + k * 3.1, f); f *= 2; a *= .5; }
    d[(j * N + i) * 4 + c] = clamp(127.5 + s * 200, 0, 255);
  }
  return finish(new THREE.DataTexture(d, N, N));
}

/* Tiling 3D noise for the clouds: soft Perlin billows carved with cellular noise */
export function volumeTexture(N) {
  const r = rng(99), cells = n => ({n, p: Float32Array.from({length: n * n * n * 3}, r)}), C = [cells(4), cells(8)];
  const worley = ({n, p}, x, y, z) => {
    x *= n; y *= n; z *= n; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const o = ((((Z + k + n) % n) * n + (Y + j + n) % n) * n + (X + i + n) % n) * 3, a = X + i + p[o] - x, b = Y + j + p[o + 1] - y, c = Z + k + p[o + 2] - z, q = a * a + b * b + c * c; if (q < m) m = q;
    }
    return 1 - Math.min(Math.sqrt(m), 1);
  };
  const d = new Uint8Array(N * N * N); let q = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x / N, b = y / N, c = z / N, pn = perlin(a * 4, b * 4, c * 4, 4) * .6 + perlin(a * 8, b * 8, c * 8, 8) * .3 + perlin(a * 16, b * 16, c * 16, 16) * .18;
    d[q++] = clamp((worley(C[0], a, b, c) * .55 + worley(C[1], a, b, c) * .3 + pn * .45 + .02) * 255, 0, 255);
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/* ---------- Islands ----------
   Each kind is a function of (x, y) in -1..1 giving a height where 0 is the waterline and 1 the tallest peak. */
const KINDS = {
  volcano(x, y, s) {
    const w = fbm(x * 2.2 + s, y * 2.2, s, 4) * .34, r = Math.hypot(x, y) + w, a = Math.atan2(y, x), m = 1 - r / .8;
    if (m < 0) return m * .9;
    const cone = Math.pow(m, 1.75), gully = 1 - .3 * Math.abs(perlin(Math.cos(a) * 4 + s, Math.sin(a) * 4, r * 1.5)) * (1 - m) * 2.4, crater = smooth(.17, .03, Math.hypot(x, y) + w * .4) * .34;
    return .035 + cone * 1.15 * gully + ridged(x * 3, y * 3, s) * m * .22 - crater;
  },
  range(x, y, s) {
    const w = fbm(x * 2 + s, y * 2, s, 4), r = Math.hypot(x * .82, y * 1.75 + Math.sin(x * 2.6 + s) * .42) + w * .4, m = 1 - r / .8;
    return m < 0 ? m * .8 : .02 + Math.pow(m, .85) * ridged(x * 2.7 + s, y * 2.7, s) * 1.3;
  },
  twin(x, y, s) {
    const w = fbm(x * 2.4 + s, y * 2.4, s, 4) * .36, p = (cx, cy, k) => 1 - (Math.hypot(x - cx, y - cy) + w) / k, a = p(-.3, -.16, .55), b = p(.36, .26, .42), m = Math.max(a, b);
    return m < 0 ? m * .7 : .02 + Math.pow(Math.max(a, 0), 1.2) * .5 + Math.pow(Math.max(b, 0), 1.2) * .36 + ridged(x * 3.4, y * 3.4, s) * Math.pow(m, .9) * .72;
  },
  atoll(x, y, s) {
    const w = fbm(x * 2 + s, y * 2, s, 5) * .34, r = Math.hypot(x, y * 1.15) + w, ring = .13 - Math.abs(r - .56), gap = perlin(x * 2.3 + s, y * 2.3, 5) * .12;
    return r > .56 ? Math.min((ring + gap) * .55, .07) - (r > .75 ? (r - .75) * 1.6 : 0) : Math.max(Math.min((ring + gap) * .55, .07), -.075);
  },
  islets(x, y, s) {
    const r = Math.hypot(x, y), n = fbm(x * 3.1 + s * 3, y * 3.1, s, 6), m = n * 1.5 - .1 + (1 - r) * .16 - Math.max(0, r - .62) * 2;
    return m < 0 ? m * .55 : m * .9 + ridged(x * 5, y * 5, s) * m * .8;
  },
};

/* Rain-drop erosion: water runs downhill, cutting valleys and dropping silt, which is what makes slopes look real */
function erode(h, N, drops, seed) {
  const r = rng(seed);
  for (let n = 0; n < drops; n++) {
    let x = 2 + r() * (N - 5), y = 2 + r() * (N - 5), dx = 0, dy = 0, v = 1, water = 1, silt = 0;
    if (h[(y | 0) * N + (x | 0)] < .03) continue;
    for (let i = 0; i < 44; i++) {
      const X = x | 0, Y = y | 0, u = x - X, w = y - Y, o = Y * N + X, a = h[o], b = h[o + 1], c = h[o + N], d = h[o + N + 1];
      const gx = (b - a) * (1 - w) + (d - c) * w, gy = (c - a) * (1 - u) + (d - b) * u, z = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w;
      dx = dx * .12 - gx * .88; dy = dy * .12 - gy * .88; const l = Math.hypot(dx, dy); if (l < 1e-7) break; dx /= l; dy /= l;
      x += dx; y += dy; if (x < 2 || y < 2 || x > N - 4 || y > N - 4) break;
      const P = x | 0, Q = y | 0, f = x - P, g = y - Q, q = Q * N + P, z2 = h[q] * (1 - f) * (1 - g) + h[q + 1] * f * (1 - g) + h[q + N] * (1 - f) * g + h[q + N + 1] * f * g, dz = z2 - z;
      const cap = Math.max(-dz, .0008) * v * water * 5; let e;
      if (silt > cap || dz > 0) { e = dz > 0 ? Math.min(dz, silt) : (silt - cap) * .3; silt -= e; } else { e = -Math.min((cap - silt) * .3, -dz); silt -= e; }
      h[o] += e * (1 - u) * (1 - w); h[o + 1] += e * u * (1 - w); h[o + N] += e * (1 - u) * w; h[o + N + 1] += e * u * w;
      v = Math.sqrt(Math.max(0, v * v - dz * 9)); water *= .97; if (z2 < -.01) break;
    }
  }
}

export function islandMap(kind, seed, N, drops) {
  const h = new Float32Array(N * N), f = KINDS[kind];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1, y = j / (N - 1) * 2 - 1, e = Math.max(Math.abs(x), Math.abs(y)); h[j * N + i] = Math.max(lerp(f(x, y, seed), -.5, smooth(.82, .99, e)), -.5); }
  if (kind !== 'atoll') erode(h, N, drops, seed * 1000 + 7);
  const half = new Uint16Array(N * N); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(h[i]);
  const tex = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const at = (x, y) => { const u = clamp((x * .5 + .5) * (N - 1), 0, N - 1.001), v = clamp((y * .5 + .5) * (N - 1), 0, N - 1.001), X = u | 0, Y = v | 0, a = u - X, b = v - Y, o = Y * N + X; return lerp(lerp(h[o], h[o + 1], a), lerp(h[o + N], h[o + N + 1], a), b); };
  return {kind, tex, at, N};
}
