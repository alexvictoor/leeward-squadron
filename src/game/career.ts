/* What lasts from one flight to the next: money, upgrades, medals and the last safe point. */

import { MISSIONS, placeOf } from './missions';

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
  armor: [600, 1500, 3200],
  guns: [700, 1700, 3600],
  engine: [500, 1200, 2600],
  bombs: [500, 1300, 2800],
  roll: [400, 1000, 2200],
  wingmen: [2400],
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
  /* The second mission of the campaign before this one */
  return campaign === 0 || isWon(career, stage - 3);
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

/** A career from storage. */
export const readCareer = (saved: unknown): Career => saved as Career;
