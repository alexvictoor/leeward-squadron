/* Textures drawn at start-up from noise: waves, surface detail and cloud, and the height maps that shaders read. */
import * as THREE from 'three';
import type { Island } from '../land/island';
import { perlin } from '../land/noise';
import { clamp, seeded } from '../math';

function finish<T extends THREE.DataTexture>(t: T): T {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* Sea surface: a sum of wind-aligned waves that tiles. Red and green hold the slope, blue the height */
export function waveTexture(N = 256) {
  const r = seeded(77),
    W: [number, number, number, number][] = [];
  for (let i = 0; i < 46; i++) {
    const k = 2 + Math.pow(r(), 1.7) * 26,
      a = (r() + r() + r() - 1.5) * 1.5 + 1.1,
      kx = Math.round(Math.cos(a) * k),
      ky = Math.round(Math.sin(a) * k),
      l = Math.hypot(kx, ky);
    if (l) W.push([kx, ky, r() * 6.283, Math.pow(l, -1.25)]);
  }
  const f = new Float32Array(N * N * 3);
  let ms = 0,
    mh = 0;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let h = 0,
        sx = 0,
        sy = 0;
      for (const [kx, ky, p, A] of W) {
        const q = ((kx * i + ky * j) / N) * 6.28318 + p,
          s = Math.sin(q),
          c = Math.cos(q);
        h += A * (1 - Math.abs(s)) * 1.2 - A * 0.43;
        const d = -Math.sign(s) * c * A * 1.2;
        sx += d * kx;
        sy += d * ky;
      }
      const o = (j * N + i) * 3;
      f[o] = sx;
      f[o + 1] = sy;
      f[o + 2] = h;
      ms = Math.max(ms, Math.abs(sx), Math.abs(sy));
      mh = Math.max(mh, Math.abs(h));
    }
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = 127.5 + (f[i * 3] / ms) * 127;
    d[i * 4 + 1] = 127.5 + (f[i * 3 + 1] / ms) * 127;
    d[i * 4 + 2] = 127.5 + (f[i * 3 + 2] / mh) * 127;
    d[i * 4 + 3] = 255;
  }
  const t = finish(new THREE.DataTexture(d, N, N));
  t.anisotropy = 4;
  return t;
}

/* Four independent tiling fractal noises, one per channel */
export function noiseTexture(N = 256) {
  const d = new Uint8Array(N * N * 4),
    amp = [
      [4, 5],
      [6, 5],
      [16, 3],
      [32, 2],
    ];
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++)
      for (let c = 0; c < 4; c++) {
        let [f, o] = amp[c];
        let s = 0,
          a = 0.55;
        for (let k = 0; k < o; k++) {
          s += a * perlin((i / N) * f, (j / N) * f, c * 9.3 + k * 3.1, f);
          f *= 2;
          a *= 0.5;
        }
        d[(j * N + i) * 4 + c] = clamp(127.5 + s * 200, 0, 255);
      }
  return finish(new THREE.DataTexture(d, N, N));
}

/* Tiling 3D noise for the clouds: soft Perlin billows carved with cellular noise */
export function volumeTexture(N: number) {
  const r = seeded(99),
    cells = (n: number) => ({ n, p: Float32Array.from({ length: n * n * n * 3 }, r) }),
    C = [cells(4), cells(8)];
  const worley = ({ n, p }: ReturnType<typeof cells>, x: number, y: number, z: number) => {
    x *= n;
    y *= n;
    z *= n;
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z);
    let m = 9;
    for (let k = -1; k < 2; k++)
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const o = ((((Z + k + n) % n) * n + ((Y + j + n) % n)) * n + ((X + i + n) % n)) * 3,
            a = X + i + p[o] - x,
            b = Y + j + p[o + 1] - y,
            c = Z + k + p[o + 2] - z,
            q = a * a + b * b + c * c;
          if (q < m) m = q;
        }
    return 1 - Math.min(Math.sqrt(m), 1);
  };
  const d = new Uint8Array(N * N * N);
  let q = 0;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const a = x / N,
          b = y / N,
          c = z / N,
          pn =
            perlin(a * 4, b * 4, c * 4, 4) * 0.6 +
            perlin(a * 8, b * 8, c * 8, 8) * 0.3 +
            perlin(a * 16, b * 16, c * 16, 16) * 0.18;
        d[q++] = clamp(
          (worley(C[0], a, b, c) * 0.55 + worley(C[1], a, b, c) * 0.3 + pn * 0.45 + 0.02) * 255,
          0,
          255,
        );
      }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** An island's heights, for shaders. */
export function heightTexture({ heights, size }: Island) {
  const half = Uint16Array.from(heights, (height) => THREE.DataUtils.toHalfFloat(height));
  const texture = new THREE.DataTexture(half, size, size, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
