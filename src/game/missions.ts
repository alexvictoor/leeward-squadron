/* The four sectors: their rules, their islands and their weather. */
import type { IslandKind } from '../land/island';
import type { Wave } from './waves';

export type BossType = 'flyingboat' | 'carrier' | 'battleship';

export interface Mission {
  name: string;
  brief: string;
  /** Kinds of island, and the least and greatest stretch of sea between two of them. */
  kinds: readonly IslandKind[];
  gap: readonly [number, number];
  boss: BossType;
  /** Waves in the order in which they join in. */
  waves: readonly Wave[];
  /** Root note of the music. */
  key: number;
  look: Look;
}

export interface Look {
  deep: string;
  shallow: string;
  skyTop: string;
  skyLow: string;
  sun: string;
  sunPower: number;
  sunDirection: readonly [number, number, number];
  cloud: number;
  cloudDensity: number;
  fog: number;
  haze: number;
  /** Roughness of the sea. */
  chop: number;
  rain: number;
}

export const MISSIONS: readonly Mission[] = [
  {
    name: 'Lagoon Morning',
    brief: 'Clear skies over the atolls',
    kinds: ['atoll', 'islets', 'twin', 'volcano'],
    gap: [60, 190],
    boss: 'flyingboat',
    waves: ['vee', 'tail', 'vee', 'swoop', 'line', 'ship', 'turn', 'bomber'],
    key: 45,
    look: {
      deep: '#04395f',
      shallow: '#1fc7bd',
      skyTop: '#2f78c8',
      skyLow: '#b4d8ec',
      sun: '#fff0d2',
      sunPower: 3.1,
      sunDirection: [-0.62, 0.62, -0.5],
      cloud: 0.36,
      cloudDensity: 1,
      fog: 0.02,
      haze: 0.95,
      chop: 0.16,
      rain: 0,
    },
  },
  {
    name: 'The Misty Slot',
    brief: 'Volcanoes in the fog',
    kinds: ['volcano', 'range', 'range', 'twin'],
    gap: [0, 90],
    boss: 'carrier',
    waves: ['swoop', 'tail', 'turn', 'ship', 'vee', 'bomber', 'ace'],
    key: 43,
    look: {
      deep: '#0b3a45',
      shallow: '#3fae9c',
      skyTop: '#7fa3ad',
      skyLow: '#d3dcd6',
      sun: '#ffe9c4',
      sunPower: 2.3,
      sunDirection: [0.6, 0.4, -0.7],
      cloud: 0.4,
      cloudDensity: 0.9,
      fog: 0.85,
      haze: 1.1,
      chop: 0.15,
      rain: 0,
    },
  },
  {
    name: 'Typhoon',
    brief: 'Fly through the squall line',
    kinds: ['range', 'islets', 'volcano'],
    gap: [160, 330],
    boss: 'flyingboat',
    waves: ['pincer', 'line', 'turn', 'ace', 'bomber', 'ship', 'tail'],
    key: 40,
    look: {
      deep: '#0c2530',
      shallow: '#3b8580',
      skyTop: '#3c4d5a',
      skyLow: '#8798a0',
      sun: '#c9dcea',
      sunPower: 1.15,
      sunDirection: [-0.3, 0.75, -0.55],
      cloud: 0.72,
      cloudDensity: 1.4,
      fog: 0.25,
      haze: 1.35,
      chop: 1,
      rain: 1,
    },
  },
  {
    name: 'Last Light',
    brief: 'One more sortie before dark',
    kinds: ['twin', 'range', 'volcano', 'atoll'],
    gap: [60, 190],
    boss: 'battleship',
    waves: ['pincer', 'tail', 'turn', 'ship', 'ship', 'ace', 'bomber', 'line'],
    key: 41,
    look: {
      deep: '#14407f',
      shallow: '#3f9fb5',
      skyTop: '#4a63b0',
      skyLow: '#dfa098',
      sun: '#ffa865',
      sunPower: 3.3,
      sunDirection: [-0.3, 0.15, -0.94],
      cloud: 0.4,
      cloudDensity: 1,
      fog: 0.1,
      haze: 0.95,
      chop: 0.16,
      rain: 0,
    },
  },
];

/** The mission being flown, or shown behind the menu. */
export const missionOf = (run: { stage: number }): Mission => MISSIONS[run.stage];
