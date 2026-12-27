/*
 * The street plan of the German towns. Streets wind along the flight, and other streets cross them, which leaves
 * blocks of every shape. `y` is measured along the whole flight. The shaders have the same sums, so change both together.
 */
import { smooth } from '../math';

/** Length of a town together with the open country behind it, and how much of that is town. */
export const TOWN = 1800;
const BUILT = 1430;

const modulo = (a: number, b: number) => ((a % b) + b) % b;
const { sin, abs, min, floor, round } = Math;

/** Where a street along the flight is at `y`. Street 0 is the main street, which vehicles use. */
export const street = (k: number, y: number) =>
  44 * k + 17 * sin(y * 0.0112 + k * 0.4) + 5 * sin(y * 0.027 + 1 + k * 0.9);

/** A river flows where this street would be. */
export const WATERWAY = -3;

/** Direction of a street, as an angle around the vertical. */
export const streetTurn = (k: number, y: number) => Math.atan((street(k, y + 2) - street(k, y - 2)) / 4);

/** Where a street across the flight is at `x`. */
export const crossStreet = (j: number, x: number) =>
  74 * j + 11 * sin(j * 2.4) + 12 * sin(x * 0.024 + j * 1.7);

/** Number of the last street before a place. */
export function blockAt(x: number, y: number) {
  let k = round(x / 44) + 1,
    j = round(y / 74) + 1;
  while (street(k, y) > x) k--;
  while (crossStreet(j, x) > y) j--;
  return { k, j };
}

/** Distance to the nearest street of either kind. */
export function streetSide(x: number, y: number) {
  const { k, j } = blockAt(x, y);
  return min(x - street(k, y), street(k + 1, y) - x, y - crossStreet(j, x), crossStreet(j + 1, x) - y);
}

/** How far a place is from the ragged edge of its town, negative in open country. */
export function inTown(x: number, y: number) {
  const place = modulo(y, TOWN);
  return min(place, BUILT - place, 205 + 24 * sin(y * 0.0123) + 13 * sin(y * 0.031) - abs(x));
}

/* Whole numbers only, so that the shaders come to the same answer */
export const isPark = (k: number, j: number) => modulo(3 * k * k + 5 * j + k * j, 11) === 0;
export const inPark = (x: number, y: number) => {
  const { k, j } = blockAt(x, y);
  return isPark(k, j) && !isSquare(k, j);
};
/** A square with a church, to the left and to the right in turn. */
export const isSquare = (k: number, j: number) =>
  modulo(j, 6) === 3 && k === (modulo(floor(j / 6), 2) ? 2 : -3);

const CROSSINGS = 640;
/** Middle of a river that crosses the way. */
export const crossRiver = (n: number, x: number) =>
  CROSSINGS * (n + 0.5) + 30 * sin(x * 0.011 + n * 2) + 7 * sin(x * 0.027 + n);
export const RIVER = 11;

/** Distance from the nearest river, negative in the water. One runs beside the towns, and others cross the way. */
export function riverAt(x: number, y: number) {
  const beside = abs(x - street(WATERWAY, y)) - RIVER;
  const across = abs(y - crossRiver(floor(y / CROSSINGS), x)) * 0.92 - RIVER;
  return min(beside, across);
}

/** Bridges between two places along the flight: where streets cross a river. */
export function bridgesIn(from: number, to: number) {
  const found: { x: number; y: number; turn: number }[] = [];
  for (let n = floor(from / CROSSINGS) - 1; n <= floor(to / CROSSINGS) + 1; n++)
    for (let k = -5; k <= 5; k++) {
      if (k === WATERWAY) continue;
      let y = CROSSINGS * (n + 0.5);
      for (let i = 0; i < 12; i++) y = crossRiver(n, street(k, y));
      const x = street(k, y);
      if (y < from || y >= to || (k !== 0 && inTown(x, y) < 0)) continue;
      found.push({ x, y, turn: streetTurn(k, y) });
    }
  /* Every other street across the flight continues over the river beside the town */
  for (let j = floor(from / 74) - 1; j <= to / 74 + 1; j++) {
    if (modulo(j, 2)) continue;
    let y = 74 * j;
    for (let i = 0; i < 12; i++) y = crossStreet(j, street(WATERWAY, y));
    const x = street(WATERWAY, y),
      slope = (crossStreet(j, x + 2) - crossStreet(j, x - 2)) / 4;
    const other = min(...[-1, 0, 1].map((n) => abs(y - crossRiver(floor(y / CROSSINGS) + n, x))));
    if (y < from || y >= to || inTown(x, y) < 0 || other < 40) continue;
    found.push({ x, y, turn: Math.atan2(1, slope) });
  }
  return found;
}

/** Share of the lots that have a house: fewer towards the edge of a town. */
export const crowding = (x: number, y: number) => 0.95 * smooth(-20, 70, inTown(x, y));
