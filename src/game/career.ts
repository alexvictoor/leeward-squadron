/* What lasts from one flight to the next: money, upgrades, medals and the last safe point. */

import { CAMPAIGNS, MISSIONS, placeOf } from './missions';

export const UPGRADES = ['armor', 'guns', 'engine', 'bombs', 'roll', 'wingmen'] as const;
export type Upgrade = (typeof UPGRADES)[number];

export type Medal = 'bronze' | 'silver' | 'gold';

/** Where a mission goes on after being shot down, or after coming back another day. */
export interface SafePoint {
  mission: string;
  /** Safe points passed so far. */
  point: number;
  distance: number;
  done: number;
  power: number;
  score: number;
  hits: number;
}

export interface Career {
  /** How many times all campaigns have been won. Every tour is harder than the one before. */
  tour: number;
  safe: SafePoint | null;
  money: number;
  /** The best medal of each mission that has been won, by its id. */
  medals: Record<string, Medal>;
  /** Levels bought. */
  upgrades: Record<Upgrade, number>;
}

/** Prices of each level. */
export const PRICES: Record<Upgrade, readonly number[]> = {
  armor: [900, 2600, 6000],
  guns: [1000, 3000, 7000],
  engine: [700, 2200, 5000],
  bombs: [700, 2200, 5000],
  roll: [600, 1800, 4200],
  wingmen: [5000],
};

export const newCareer = (): Career => ({
  tour: 0,
  safe: null,
  money: 0,
  medals: {},
  upgrades: { armor: 0, guns: 0, engine: 0, bombs: 0, roll: 0, wingmen: 0 },
});

/** Price of the next level, or nothing when there is none left. */
export const priceOf = ({ upgrades }: Career, upgrade: Upgrade): number | null =>
  PRICES[upgrade][upgrades[upgrade]] ?? null;

export function buy(career: Career, upgrade: Upgrade): boolean {
  const price = priceOf(career, upgrade);
  if (price === null || price > career.money) return false;
  career.money -= price;
  career.upgrades[upgrade]++;
  return true;
}

const isWon = ({ medals }: Career, stage: number) => MISSIONS[stage].id in medals;

export function isOpen(career: Career, stage: number): boolean {
  const { campaign, place } = placeOf(stage);
  if (place > 0) return isWon(career, stage - 1);
  const first = CAMPAIGNS[campaign - 1]?.theatre !== CAMPAIGNS[campaign].theatre;
  /* The second mission of the campaign before this one */
  return first || isWon(career, stage - 3);
}

export function nextMission(career: Career): number {
  if (career.safe) return MISSIONS.findIndex(({ id }) => id === career.safe!.mission);
  return Math.max(
    0,
    MISSIONS.findIndex((_, stage) => !isWon(career, stage)),
  );
}

export const allWon = (career: Career) => MISSIONS.every((_, stage) => isWon(career, stage));

export function nextTour(career: Career): boolean {
  if (!allWon(career)) return false;
  Object.assign(career, { tour: career.tour + 1, medals: {}, safe: null });
  return true;
}

const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];

/** A whole number from 0 up to `most`, or 0 for anything that is not a whole number. */
const count = (value: unknown, most = Infinity) =>
  Number.isInteger(value) ? Math.min(Math.max(value as number, 0), most) : 0;
const amount = (value: unknown) => (Number.isFinite(value) ? Math.max(value as number, 0) : 0);
const fields = (value: unknown) =>
  (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;

/** A career from storage, where anything may have happened to it. */
export function readCareer(saved: unknown): Career {
  const { money, tour, upgrades, medals, safe } = fields(saved),
    career = newCareer();
  career.money = count(money);
  career.tour = count(tour);
  for (const upgrade of UPGRADES)
    career.upgrades[upgrade] = count(fields(upgrades)[upgrade], PRICES[upgrade].length);
  for (const { id } of MISSIONS) {
    const medal = MEDALS.find((one) => one === fields(medals)[id]);
    if (medal) career.medals[id] = medal;
  }
  career.safe = readSafePoint(fields(safe));
  return career;
}

function readSafePoint({ mission, point, distance, done, power, score, hits }: Record<string, unknown>) {
  const known = MISSIONS.find(({ id }) => id === mission);
  if (!known) return null;
  return {
    mission: known.id,
    point: count(point, 2),
    distance: amount(distance),
    done: count(done),
    power: Math.max(1, count(power, 4)),
    score: amount(score),
    hits: count(hits),
  };
}

/** What the aircraft can do with the upgrades it has. */
export function fitting({ upgrades }: Career) {
  return {
    armor: 5 + upgrades.armor,
    /** Speed to the sides, up and down, compared with a standard engine. */
    agility: 1 + 0.1 * upgrades.engine,
    bombs: 3 + upgrades.bombs,
    /** Seconds to load a bomb. */
    loading: 4.5 / (1 + 0.22 * upgrades.bombs),
    /** How fast the bar for rolls fills up, out of 100 a second. */
    stunt: 9 * (1 + 0.35 * upgrades.roll),
    /** Damage of one bullet. */
    bullet: 1 + 0.3 * upgrades.guns,
  };
}
