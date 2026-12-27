/*
 * Where villages, towns and their roads are. Everything follows from the place along the flight, so that the houses
 * stand beside the streets that the ground shader paints. `y` is measured along the whole flight, as in `coastHeight`.
 */
import { between, seeded } from '../math';
import {
  blockAt,
  bridgesIn,
  crossStreet,
  crowding,
  inPark,
  inTown,
  isSquare,
  RIVER,
  riverAt,
  street,
  streetSide,
  streetTurn,
  WATERWAY,
} from './town';

export type Settled = 'fields' | 'town';
export type BuildingKind =
  'house' | 'farm' | 'cottage' | 'tall' | 'timber' | 'villa' | 'hall' | 'church' | 'cathedral' | 'bridge';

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

/** Middle of the road that vehicles use. In the fields it is straight. */
export const roadAt = (land: Settled, y: number) => (land === 'town' ? street(0, y) : 0);

/** There is a village on every so many rows of fields. */
export const VILLAGE = 8;

const modulo = (a: number, b: number) => ((a % b) + b) % b;

export function buildingsIn(land: Settled, row: number): Building[] {
  const random = seeded((modulo(row, 9973) + 1) * 104729 + 17);
  for (let i = 0; i < 3; i++) random();
  if (land === 'fields') return fieldRow(row, random);
  return townRow(row, random);
}

const QUARTER_TURN = Math.PI / 2;

/** Nothing taller than this may stand where the player can fly, up to `CORRIDOR` to the side. */
const LOW = 12.2;
const CORRIDOR = 41;
const PAVEMENT = 5.2;

/* Houses on both sides of every street, each as wide and deep as chance and the block allow */
function townRow(row: number, random: () => number): Building[] {
  const found: Building[] = [],
    from = row * ROW,
    to = from + ROW;
  for (const { x, y, turn } of bridgesIn(from, to))
    found.push({ kind: 'bridge', x, y, turn, width: 11, depth: RIVER * 2 + 13, height: 2.4, tint: 0 });
  if (inTown(0, from + ROW / 2) < 0) return found.concat(farms(row, random));
  for (let k = -6; k <= 6; k++) {
    church(found, k, from, to);
    if (k === WATERWAY) continue;
    for (const side of [-1, 1]) {
      let y = from + random() * 4;
      while (y < to - 6) {
        const front = random() < 0.12 ? between(random, 14, 20) : between(random, 5.5, 12),
          middle = y + front / 2;
        /* Where the street bends, houses would lean into each other */
        y += 14 * Math.abs(streetTurn(k, y + front) - streetTurn(k, y));
        y += front + (random() < 0.45 ? 0.4 : between(random, 1.5, 6));
        if (y > to + 1) break;
        const house = lot(k, side, middle, front, random);
        if (house) found.push(house);
      }
    }
  }
  return found;
}

function lot(k: number, side: number, y: number, front: number, random: () => number): Building | null {
  const [chance, deep, high, back, tint] = [random(), random(), random(), random(), random()];
  const edge = street(k, y),
    room = Math.abs(street(k + side, y) - edge) / 2 - PAVEMENT - 1.5;
  /* Where a block is narrow, only one of its two streets has houses */
  const depth = Math.min(front > 13 ? between(random, 9, 12) : 6 + deep * 5, room < 6 ? room * 2 - 6 : room);
  if (depth < 5 || (room < 6 && side < 0) || chance > crowding(edge, y)) return null;
  const setBack = Math.min(back * back * 5, Math.max(room - depth, 0));
  /* The end of a long house comes closer to a street that bends */
  const turn = streetTurn(k, y),
    x = edge + side * ((PAVEMENT + setBack + depth / 2) / Math.cos(turn) + front * 0.05);
  const reach = Math.hypot(front, depth) / 2;
  if (riverAt(x, y) < reach + 1.5 || inPark(x, y)) return null;
  const { k: block, j } = blockAt(x, y);
  if (isSquare(block, j)) return null;
  if (Math.min(y - crossStreet(j, x), crossStreet(j + 1, x) - y) < front / 2 + depth * 0.15 + PAVEMENT)
    return null;
  const gable = front < 9 && high > 0.45,
    kind = kindOf(front, depth, tint);
  const height =
    { cottage: 5 + high * 1.6, villa: 8 + high * 3, hall: 9.5 + high * 6 }[kind as string] ?? 8 + high * 7;
  /* The ridge runs along `depth`: towards the street for a gable, and along it otherwise */
  return {
    kind,
    x,
    y,
    turn: gable ? turn + QUARTER_TURN : turn,
    width: gable ? front : depth,
    depth: gable ? depth : front,
    height: Math.abs(x) - reach < CORRIDOR ? Math.min(height, LOW - high) : height,
    tint: (tint * 7) % 1,
  };
}

function kindOf(front: number, depth: number, chance: number): BuildingKind {
  if (front > 13) return 'hall';
  if (front < 7 && depth < 8) return chance < 0.6 ? 'cottage' : 'timber';
  if (front > 10) return chance < 0.6 ? 'villa' : 'tall';
  return chance < 0.42 ? 'timber' : chance < 0.86 ? 'tall' : 'villa';
}

function church(found: Building[], k: number, from: number, to: number) {
  for (let j = Math.floor(from / 74) - 1; j <= to / 74 + 1; j++) {
    if (!isSquare(k, j)) continue;
    const middle = 44 * (k + 0.5),
      y = (crossStreet(j, middle) + crossStreet(j + 1, middle)) / 2,
      x = (street(k, y) + street(k + 1, y)) / 2;
    if (y < from || y >= to || inTown(x, y) < 0 || streetSide(x, y) < 9 || riverAt(x, y) < 14) continue;
    found.push({
      kind: 'cathedral',
      x,
      y,
      turn: streetTurn(k, y),
      width: 9.5,
      depth: 23,
      height: 35,
      tint: 0,
    });
  }
}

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
  if (riverAt(side * x, row * ROW + y) < 24) return found;
  build('farm', side * x, y, { turn, depth: 14 });
  build('house', side * x + Math.cos(turn) * 13, y - Math.sin(turn) * 13, { turn: turn + QUARTER_TURN });
  return found;
}
