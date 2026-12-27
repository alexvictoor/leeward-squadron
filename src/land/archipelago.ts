/* The islands around the aircraft. They drift towards it and are used again, with a new shape, once they are behind. */
import { between, TAU, type Random } from '../math';
import { type Coast, coastHeight } from './coast';
import { hillHeight } from './hills';
import { heightAt, type Island, type IslandKind } from './island';

/** The shaders have room for this many islands at once. */
export const SLOTS = 3;

/** What a mission says about its land. */
export interface Terrain {
  kinds: readonly IslandKind[];
  /** The least and greatest gap between two islands. */
  gap: readonly [number, number];
  /** Whether there is water between them. */
  sea?: boolean;
  coast?: Coast;
  /** Height of hills that roll on through the whole flight. */
  hills?: number;
}

export interface Isle {
  on: boolean;
  shape: Island;
  x: number;
  z: number;
  /** Half the width. */
  size: number;
  /** Height of the tallest peak, roughly. */
  height: number;
  /** Angle around the vertical. */
  turn: number;
}

/* Islands appear this far ahead, hidden by haze, and are dropped this far behind */
const AHEAD = -1050;
const BEHIND = 70;

/** These are always low. */
const FLAT: readonly IslandKind[] = ['atoll', 'islets', 'dunes', 'stacks', 'hills'];

export class Archipelago {
  readonly isles: Isle[];
  /** Distance to fly before the next island appears. */
  next = 120;
  /** The shore along the flight, if there is one, and how far the flight has come along it. */
  coast: Coast | null = null;
  way = 0;
  hills = 0;

  constructor(
    private readonly shapes: readonly Island[],
    private readonly random: Random,
  ) {
    this.isles = Array.from({ length: SLOTS }, () => ({
      on: false,
      shape: shapes[0],
      x: 0,
      z: 0,
      size: 1,
      height: 0,
      turn: 0,
    }));
  }

  /** Height of the ground above the waterline, negative under water. */
  groundAt(x: number, z: number): number {
    let height = this.coast ? Math.max(coastHeight(this.coast, x, z - this.way), -1) : -1;
    if (this.hills) height = Math.max(height, hillHeight(this.hills, x, z - this.way));
    for (const isle of this.isles) {
      if (!isle.on) continue;
      const dx = x - isle.x,
        dz = z - isle.z;
      const cos = Math.cos(isle.turn),
        sin = Math.sin(isle.turn);
      const u = (dx * cos - dz * sin) / isle.size,
        v = (dx * sin + dz * cos) / isle.size;
      if (Math.abs(u) < 1 && Math.abs(v) < 1)
        height = Math.max(height, heightAt(isle.shape, u, v) * isle.height);
    }
    return height;
  }

  /** Give an island a new shape and place, with its near edge at `z`. */
  place(isle: Isle, mission: Pick<Terrain, 'kinds' | 'sea'>, z: number) {
    const kind = this.pick(mission.kinds);
    const shape = this.pick(this.shapes.filter((s) => s.kind === kind));
    const flat = FLAT.includes(kind);
    /* Hills have roads and villages between them, so they stay to the sides */
    const inPath = this.random() < 0.42 && kind !== 'hills';
    /* Islands are broad. Stacks are only rocks off a coast */
    const wide = mission.sea && kind !== 'stacks' ? 1.6 : 1;
    const size = wide * (flat ? between(this.random, 85, 130) : between(this.random, 105, 170));
    const either = this.random() < 0.5 ? -1 : 1;
    const side = this.coast ? -Math.sign(this.coast.shore) : either;
    Object.assign(isle, {
      on: true,
      shape,
      size,
      height: flat ? 34 : inPath ? between(this.random, 30, 42) : between(this.random, 46, 76),
      turn: between(this.random, 0, TAU),
      x: inPath
        ? between(this.random, -45, 45)
        : side * (size * 0.85 + (kind === 'hills' ? 25 : 0) + between(this.random, 30, 180)),
      z: z - size,
    });
  }

  /** Lay out land for a flight that is about to begin. */
  arrange(mission: Terrain) {
    this.coast = mission.coast ?? null;
    this.hills = mission.hills ?? 0;
    this.way = 0;
    if (!mission.kinds.length) return this.clear();
    let edge = between(this.random, -350, -200);
    for (const isle of this.isles) {
      isle.on = false;
      if (edge < AHEAD) continue;
      this.place(isle, mission, edge);
      edge -= isle.size * 1.3 + between(this.random, ...mission.gap);
    }
    this.next = Math.max(AHEAD - edge, 0) + 40;
  }

  update(dt: number, speed: number, mission: Terrain) {
    this.way += speed * dt;
    this.next -= speed * dt;
    if (this.next <= 0 && mission.kinds.length) {
      const free = this.isles.find((isle) => !isle.on);
      if (free) this.place(free, mission, AHEAD);
      this.next = free ? free.size * 1.3 + between(this.random, ...mission.gap) : 20;
    }
    for (const isle of this.isles) {
      if (!isle.on) continue;
      isle.z += speed * dt;
      if (isle.z - isle.size > BEHIND) isle.on = false;
    }
  }

  /** Remove the islands that would not be behind yet after this distance. */
  clearAfter(distance: number) {
    for (const isle of this.isles) if (isle.z - isle.size + distance < BEHIND) isle.on = false;
  }

  /** Hold back new islands for at least this distance. */
  keepClear(distance: number) {
    this.next = Math.max(this.next, distance);
  }

  /** Remove every island. */
  clear() {
    for (const isle of this.isles) isle.on = false;
    this.next = 40;
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)];
  }
}
