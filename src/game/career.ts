/* What lasts from one flight to the next: money, upgrades, medals and the last safe point. */

export const UPGRADES = ['armor', 'guns', 'engine', 'bombs', 'roll', 'wingmen'] as const;
export type Upgrade = (typeof UPGRADES)[number];

export interface Career {
  money: number;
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
  money: 0,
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
