/*
 * Where villages, towns and their roads are. Everything follows from the place along the flight, so that the houses
 * stand beside the streets that the ground shader paints. `y` is measured along the whole flight, as in `coastHeight`.
 */
import { seeded } from '../math';

export type Settled = 'fields' | 'town';
export type BuildingKind = 'house' | 'farm' | 'tall' | 'timber' | 'church' | 'cathedral';

export interface Building {
  kind: BuildingKind;
  x: number;
  y: number;
  /** Angle around the vertical. The ridge of the roof runs along `depth`. */
  turn: number;
  width: number;
  depth: number;
  /** Up to the top of the roof or spire. */
  height: number;
  /** From 0 to 1, for the colour of its walls and roof. */
  tint: number;
}

/** Buildings are worked out in rows of this depth. */
export const ROW = 60;

/** Roads that vehicles can use. They are straight, and always in the same places. */
export const LANES: Record<Settled, readonly number[]> = { fields: [0], town: [-30, 0, 30] };

/** Blocks of a town are this wide, with streets on both sides. */
export const BLOCK = 30;
/** There is a village on every so many rows of fields, and a church square on every so many rows of a town. */
export const VILLAGE = 8;
export const QUARTER = 6;
const HALF_TOWN = 9;
/** A town and the country behind it, in quarters, and how many of those are town. */
const TOWNS = 5;
const BUILT = 4;

/** Distance from the river beside a town, negative in the water. The shaders have the same sum. */
export const riverSide = (x: number, y: number) =>
  Math.abs(x + 142 + 20 * Math.sin(y * 0.0043) + 7 * Math.sin(y * 0.0131)) - 15;

const modulo = (a: number, b: number) => ((a % b) + b) % b;

export function buildingsIn(land: Settled, row: number): Building[] {
  const random = seeded((modulo(row, 9973) + 1) * 104729 + 17);
  for (let i = 0; i < 3; i++) random();
  if (land === 'fields') return fieldRow(row, random);
  return isTown(row) ? townRow(row, random) : farms(row, random);
}

/** Whether a row over the towns is built up, or open country. */
export const isTown = (row: number) => modulo(Math.floor(row / QUARTER), TOWNS) < BUILT;

const QUARTER_TURN = Math.PI / 2;

/* Two rows of houses back to back in each block, facing the streets */
function townRow(row: number, random: () => number): Building[] {
  const found: Building[] = [],
    square = squareIn(row);
  for (let block = -HALF_TOWN; block < HALF_TOWN; block++) {
    const middle = (block + 0.5) * BLOCK;
    if (block === square) {
      found.push({
        kind: 'cathedral',
        x: middle,
        y: (row + 0.5) * ROW,
        turn: 0,
        width: 9,
        depth: 21,
        height: 31,
        tint: random(),
      });
      continue;
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const [size, high, tint, gap] = [random(), random(), random(), random()];
        const y = row * ROW + 10 + i * 10,
          x = middle + side * 5.6;
        if (gap < 0.1 || riverSide(x, y) < 11) continue;
        found.push({
          kind: tint * 7 - Math.floor(tint * 7) < 0.45 ? 'timber' : 'tall',
          x,
          y,
          turn: high < 0.7 ? QUARTER_TURN : 0,
          width: 7.6 + size * 1.4,
          depth: 7.4 + size * 0.8,
          height: 8.6 + high * 3.2,
          tint,
        });
      }
  }
  return found;
}

/** The block of a row of a town that is a square with a church, if any. It is beside the way, now left, now right. */
export const squareIn = (row: number): number | null =>
  modulo(row, QUARTER) !== 2 ? null : modulo(Math.floor(row / QUARTER), 2) ? 2 : -3;

type Build = (kind: BuildingKind, x: number, y: number, more?: Partial<Building>) => void;

const builder =
  (found: Building[], row: number, random: () => number): Build =>
  (kind, x, y, more) =>
    found.push({
      kind,
      x,
      y: row * ROW + y,
      turn: 0,
      width: 6 + random() * 1.5,
      depth: 8 + random() * 3,
      height: 6 + random() * 1.8,
      tint: random(),
      ...more,
    });

/* Houses along the road and in a second row behind them, a church to the side, and farms in between villages */
function fieldRow(row: number, random: () => number): Building[] {
  const place = modulo(row, VILLAGE);
  if (place !== 3 && place !== 4) return farms(row, random);
  const found: Building[] = [],
    build = builder(found, row, random);
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const y = 8 + i * 14.5 + random() * 2;
      if (random() > 0.12) build('house', side * (12 + random() * 2), y);
      if (random() < 0.6)
        build('house', side * (29 + random() * 5), y, { turn: QUARTER_TURN + (random() - 0.5) * 0.5 });
    }
  const side = modulo(Math.floor(row / VILLAGE), 2) ? 1 : -1;
  if (place === 3)
    build('church', side * 56, 50, { turn: QUARTER_TURN * side, width: 8, depth: 17, height: 22 });
  return found;
}

function farms(row: number, random: () => number): Building[] {
  const found: Building[] = [],
    build = builder(found, row, random);
  if (random() > 0.55) return found;
  /* On the left only near the road, because towns have their river there */
  const x = 62 + random() * 110,
    y = 16 + random() * 24,
    turn = random() * 3;
  const side = modulo(row, 2) && x < 100 ? -1 : 1;
  build('farm', side * x, y, { turn, depth: 14 });
  build('house', side * x + Math.cos(turn) * 13, y - Math.sin(turn) * 13, { turn: turn + QUARTER_TURN });
  return found;
}
