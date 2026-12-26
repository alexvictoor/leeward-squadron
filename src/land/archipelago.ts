/* The islands around the aircraft. They drift towards it and are used again, with a new shape, once they are behind. */
import type { Random } from '../math';
import type { Island } from './island';

export class Archipelago {
  constructor(
    private readonly shapes: readonly Island[],
    private readonly random: Random,
  ) {}

  /** Height of the ground above the waterline, negative under water. */
  groundAt(_x: number, _z: number): number {
    return -1;
  }
}
