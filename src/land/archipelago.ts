/* The islands around the aircraft. They drift towards it and are used again, with a new shape, once they are behind. */
import type { Random } from '../math';
import { heightAt, type Island, type IslandKind } from './island';

/** The shaders have room for this many islands at once. */
export const SLOTS = 3;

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

export class Archipelago {
  readonly isles: Isle[];

  constructor(
    private readonly shapes: readonly Island[],
    private readonly random: Random,
  ) {
    this.isles = Array.from({ length: SLOTS }, () => ({ on: false, shape: shapes[0], x: 0, z: 0, size: 1, height: 0, turn: 0 }));
  }

  /** Height of the ground above the waterline, negative under water. */
  groundAt(x: number, z: number): number {
    let height = -1;
    for (const isle of this.isles) {
      if (!isle.on) continue;
      const dx = x - isle.x, dz = z - isle.z;
      const cos = Math.cos(isle.turn), sin = Math.sin(isle.turn);
      const u = (dx * cos - dz * sin) / isle.size, v = (dx * sin + dz * cos) / isle.size;
      if (Math.abs(u) < 1 && Math.abs(v) < 1) height = Math.max(height, heightAt(isle.shape, u, v) * isle.height);
    }
    return height;
  }

  /** Give an island a new shape and place, with its near edge at `z`. */
  place(isle: Isle, sector: { kinds: readonly IslandKind[] }, z: number) {
    const kind = this.pick(sector.kinds);
    const shape = this.pick(this.shapes.filter((s) => s.kind === kind));
    Object.assign(isle, { on: true, shape, size: 100, height: 50, z: z - 100 });
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)];
  }
}
