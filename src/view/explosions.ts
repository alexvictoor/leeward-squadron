/* Fire, smoke and spray for everything that can happen. */
import * as THREE from 'three';
import type { Land } from '../game/missions';
import { SEA } from '../game/state';
import { between, TAU } from '../math';
import { Particles } from './effects';
import { sfx } from './sound';

const rr = (low: number, high: number) => between(Math.random, low, high);
const often = (chance: number) => Math.random() < chance;
/** A random direction, scaled by a speed. */
const spread = (speed: number): [number, number] => {
  const angle = rr(0, TAU);
  return [Math.cos(angle) * speed, Math.sin(angle) * speed];
};

const DUST: Record<Land, string> = {
  tropic: '#8a7355',
  jungle: '#77694c',
  desert: '#c07a48',
  snow: '#eaf1f6',
  coast: '#cfc6ae',
  fields: '#8a7452',
  town: '#9a8b78',
};

export class Explosions {
  readonly fire: Particles;
  readonly smoke: Particles;
  /** What bullets and wheels throw up. */
  land: Land = 'tropic';

  constructor(air: THREE.Scene, phone: boolean) {
    this.smoke = new Particles(air, phone ? 700 : 1300, true, 5);
    this.fire = new Particles(air, 1700, false, 8);
  }

  update(dt: number, speed: number) {
    this.fire.update(dt, speed * 0.5);
    this.smoke.update(dt, speed);
  }

  /** In the air. */
  blast(x: number, y: number, z: number, k: number) {
    for (let i = 0; i < 16 * k; i++) {
      const [vx, vy] = spread(rr(0, 13) * k);
      this.fire.put(
        x,
        y,
        z,
        vx,
        vy,
        rr(-9, 9),
        i % 3 ? '#ff7a1e' : '#ffe2a0',
        2.4 * k,
        7 * k,
        rr(0.25, 0.7),
        1.5,
      );
    }
    for (let i = 0; i < 20 * k; i++) {
      const [vx, vy] = spread(rr(16, 50));
      this.fire.put(x, y, z, vx, vy, rr(-25, 25), '#ffc25a', 0.7, 0.2, rr(0.35, 0.9), 2.2, 30);
    }
    for (let i = 0; i < 12 * k; i++) {
      const [vx, vy] = spread(rr(0, 9) * k);
      this.smoke.put(
        x,
        y,
        z,
        vx,
        vy,
        rr(-4, 4),
        i % 2 ? '#1c1a1a' : '#3c3632',
        2 * k,
        10 * k,
        rr(0.9, 2.2),
        0.62,
      );
    }
  }

  /** On the ground, on a ship or on the sea. */
  surfaceBlast(x: number, y: number, z: number, k: number, water = false) {
    for (let i = 0; i < 20 * k; i++) {
      const [vx, vz] = spread(rr(0, 17) * k);
      this.fire.put(
        x,
        y + 1,
        z,
        vx,
        rr(3, 26),
        vz,
        i % 3 ? '#ff7a1e' : '#ffe2a0',
        4 * k,
        11 * k,
        rr(0.3, 0.8),
        1.4,
      );
    }
    for (let i = 0; i < 16 * k; i++) {
      const [vx, vz] = spread(rr(0, 9));
      this.smoke.put(
        x,
        y + 1,
        z,
        vx,
        rr(4, 18),
        vz,
        water && i % 2 ? '#e3eef0' : '#26211f',
        4 * k,
        17 * k,
        rr(1.2, 3),
        0.7,
      );
    }
  }

  splash(x: number, z: number, k: number) {
    for (let i = 0; i < 26 * k; i++) {
      const [vx, vz] = spread(rr(0, 6));
      this.smoke.put(x, SEA + 1, z, vx, rr(12, 44) * k, vz, '#eef6f6', 1.6, 6 * k, rr(0.6, 1.3), 0.5, 34);
    }
    sfx.splash();
  }

  spark(x: number, y: number, z: number, ship: boolean) {
    if (!ship) this.fire.put(x, y, z, rr(-12, 12), rr(-4, 10), 6, '#ffd27a', 2, 0.4, 0.16, 2);
    if (!often(ship ? 0.5 : 0.4)) return;
    if (ship) this.fire.put(x, y, z, rr(-9, 9), rr(6, 18), rr(0, 9), '#ffd27a', 2.4, 0.5, 0.2, 2);
    sfx.tick();
  }

  dirt(x: number, y: number, z: number, land: boolean) {
    if (often(0.4))
      this.smoke.put(x, y + 1, z, 0, 14, 0, land ? DUST[this.land] : '#eef6f6', 1.2, 4, 0.5, 0.7, 24);
  }

  muzzle(x: number, y: number, z: number) {
    for (let i = 0; i < 4; i++)
      this.fire.put(x, y, z, rr(-4, 4), rr(4, 14), rr(0, 9), '#ffb35a', 4, 1.5, 0.18, 2);
  }

  burst(x: number, y: number, z: number) {
    this.fire.put(x, y, z, 0, 0, 0, '#ff9a3c', 9, 3, 0.16, 1.6);
    for (let i = 0; i < 9; i++) {
      const [vx, vy] = spread(rr(0, 9));
      this.smoke.put(x, y, z - 4, vx, vy, 0, '#17171b', 3, 7, rr(0.4, 0.9), 0.75);
    }
  }

  /** The player was hit. */
  sting(x: number, y: number) {
    for (let i = 0; i < 12; i++)
      this.fire.put(x, y, 0, rr(-20, 20), rr(-10, 20), rr(-25, 5), '#ffc25a', 0.8, 0.3, 0.6, 2);
  }

  scrape(x: number, y: number) {
    for (let i = 0; i < 14; i++)
      this.smoke.put(x, y - 1.2, 0, rr(-12, 12), rr(4, 18), rr(-10, 10), '#6d5a45', 2, 8, 1.2, 0.7);
  }

  /** Behind an aircraft that is going down. `k` is 2 for large ones. */
  trail(x: number, y: number, z: number, k: number) {
    this.smoke.put(
      x + rr(-0.5, 0.5),
      y,
      z,
      rr(-1, 1),
      2,
      rr(-1, 1),
      '#1d1a19',
      1.6 * k,
      6 * k,
      rr(0.9, 2),
      0.6,
    );
    if (often(0.8)) this.fire.put(x, y, z, rr(-2, 2), 3, rr(-2, 2), '#ff8a2a', 2.4 * k, 0.8, 0.3, 1.4);
  }

  /** Something badly damaged. */
  smoulder(x: number, y: number, z: number) {
    if (often(0.5)) this.smoke.put(x + rr(-6, 6), y, z + 3, 0, 0, 0, '#2a2624', 1.5, 7, 1.2, 0.6);
  }

  smoulderShip(x: number, z: number) {
    if (often(0.5))
      this.smoke.put(x + rr(-3, 3), SEA + 12, z + rr(-9, 9), 2, 11, 3, '#1b1817', 4, 15, 2.2, 0.6);
  }

  /** Explosions along the hull of a sinking ship. */
  sinking(ship: { x: number; z: number; yaw: number }, length: number, boss: boolean) {
    if (!often(boss ? 0.8 : 0.35)) return;
    const along = rr(-0.45, 0.45) * length;
    this.surfaceBlast(
      ship.x + Math.sin(ship.yaw) * along,
      SEA + 5,
      ship.z + Math.cos(ship.yaw) * along,
      rr(0.5, boss ? 1.6 : 1),
    );
    if (often(0.15)) sfx.boom(0.9);
  }
}
