/* The campaigns: what each mission asks for, the land it flies over, and its weather. */
import type { IslandKind } from '../land/island';
import type { Wave } from './waves';

export type BossType = 'flyingboat' | 'carrier' | 'battleship' | 'heavy' | 'train';

/** What wins a mission. */
export type Goal =
  | { type: 'boss'; boss: BossType }
  /** Shoot down this many aircraft. */
  | { type: 'down'; count: number }
  /** Destroy this many ships, or vehicles on land. */
  | { type: 'strike'; count: number }
  /** Fly this far. */
  | { type: 'reach'; distance: number };

/** What grows on the land, and what it is made of. */
export type Land = 'tropic' | 'jungle' | 'desert' | 'snow';

export interface Mission {
  /** Never changes, because saved games refer to it. */
  id: string;
  name: string;
  brief: string;
  goal: Goal;
  /** For winning it, before anything extra. */
  pay: number;
  /** Whether there is water between the mountains, or solid ground. */
  sea: boolean;
  land: Land;
  /** Kinds of island or mountain, and the least and greatest gap between two of them. */
  kinds: readonly IslandKind[];
  gap: readonly [number, number];
  /** Waves in the order in which they join in. */
  waves: readonly Wave[];
  /** Root note of the music. */
  key: number;
  look: Look;
}

export interface Campaign {
  id: string;
  name: string;
  brief: string;
  missions: readonly Mission[];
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
  /* From 0 to 1 */
  rain: number;
  snow?: number;
  dust?: number;
  /** Floes on the water. */
  ice?: number;
  aurora?: number;
  /** Height of the mountains on the horizon. */
  ridge?: number;
}

export const CAMPAIGNS: readonly Campaign[] = [
  {
    id: 'coral',
    name: 'Coral Sea',
    brief: 'Warm water, green islands and the first fleet.',
    missions: [
      {
        id: 'lagoon',
        name: 'Lagoon Morning',
        brief: 'Clear skies over the atolls',
        goal: { type: 'down', count: 34 },
        pay: 400,
        sea: true,
        land: 'tropic',
        kinds: ['atoll', 'islets', 'twin', 'volcano'],
        gap: [60, 190],
        waves: ['vee', 'tail', 'vee', 'swoop', 'line', 'target', 'turn', 'bomber'],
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
        id: 'slot',
        name: 'The Misty Slot',
        brief: 'Supply ships are hiding in the fog',
        goal: { type: 'strike', count: 7 },
        pay: 500,
        sea: true,
        land: 'tropic',
        kinds: ['volcano', 'range', 'range', 'twin'],
        gap: [60, 190],
        waves: ['swoop', 'tail', 'turn', 'target', 'vee', 'bomber', 'ace'],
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
        id: 'typhoon',
        name: 'Typhoon',
        brief: 'Fly through the squall line',
        goal: { type: 'boss', boss: 'flyingboat' },
        pay: 700,
        sea: true,
        land: 'tropic',
        kinds: ['range', 'islets', 'volcano'],
        gap: [160, 330],
        waves: ['pincer', 'line', 'turn', 'ace', 'bomber', 'target', 'tail'],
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
        id: 'lastlight',
        name: 'Last Light',
        brief: 'Find the carrier before dark',
        goal: { type: 'boss', boss: 'carrier' },
        pay: 1000,
        sea: true,
        land: 'tropic',
        kinds: ['twin', 'range', 'volcano', 'atoll'],
        gap: [60, 190],
        waves: ['pincer', 'tail', 'turn', 'target', 'target', 'ace', 'bomber', 'line'],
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
    ],
  },
  {
    id: 'jungle',
    name: 'Green Hell',
    brief: 'Over the mountains and rivers of New Guinea.',
    missions: [
      {
        id: 'delta',
        name: 'River Country',
        brief: 'Clear the air above the river camps',
        goal: { type: 'down', count: 42 },
        pay: 700,
        sea: false,
        land: 'jungle',
        kinds: ['towers', 'towers', 'twin'],
        gap: [20, 120],
        waves: ['vee', 'swoop', 'turn', 'target', 'line', 'bomber', 'ace'],
        key: 45,
        look: {
          deep: '#183a22',
          shallow: '#3b6b3a',
          skyTop: '#5f9fc4',
          skyLow: '#d6e2cf',
          sun: '#fff0cf',
          sunPower: 2.7,
          sunDirection: [0.5, 0.55, -0.6],
          cloud: 0.42,
          cloudDensity: 1,
          fog: 0.18,
          haze: 1.0,
          chop: 0.16,
          rain: 0,
          ridge: 0.5,
        },
      },
      {
        id: 'trail',
        name: 'Supply Trail',
        brief: 'Stop the column on the forest road',
        goal: { type: 'strike', count: 18 },
        pay: 800,
        sea: false,
        land: 'jungle',
        kinds: ['towers', 'range', 'twin'],
        gap: [0, 90],
        waves: ['swoop', 'target', 'tail', 'vee', 'turn', 'bomber', 'ace'],
        key: 43,
        look: {
          deep: '#183a22',
          shallow: '#3b6b3a',
          skyTop: '#4f93c8',
          skyLow: '#cfe3dc',
          sun: '#fff1d0',
          sunPower: 2.9,
          sunDirection: [-0.55, 0.5, -0.6],
          cloud: 0.4,
          cloudDensity: 1,
          fog: 0.12,
          haze: 1.0,
          chop: 0.16,
          rain: 0,
          ridge: 0.55,
        },
      },
      {
        id: 'cloudforest',
        name: 'Cloud Forest',
        brief: 'Carry orders through the wet valleys',
        goal: { type: 'reach', distance: 8200 },
        pay: 900,
        sea: false,
        land: 'jungle',
        kinds: ['towers', 'range', 'towers', 'volcano'],
        gap: [0, 60],
        waves: ['tail', 'pincer', 'turn', 'line', 'target', 'ace', 'bomber'],
        key: 40,
        look: {
          deep: '#16301f',
          shallow: '#355a38',
          skyTop: '#6f8f92',
          skyLow: '#bccbbd',
          sun: '#e6ead0',
          sunPower: 1.7,
          sunDirection: [0.3, 0.6, -0.7],
          cloud: 0.62,
          cloudDensity: 1.2,
          fog: 0.7,
          haze: 1.15,
          chop: 0.16,
          rain: 1,
          ridge: 0.6,
        },
      },
      {
        id: 'nightbird',
        name: 'The Big Raider',
        brief: 'Bring down the bomber that leads the raids',
        goal: { type: 'boss', boss: 'heavy' },
        pay: 1300,
        sea: false,
        land: 'jungle',
        kinds: ['range', 'volcano', 'towers'],
        gap: [30, 140],
        waves: ['pincer', 'turn', 'ace', 'target', 'line', 'bomber', 'tail'],
        key: 41,
        look: {
          deep: '#1a3524',
          shallow: '#3f6336',
          skyTop: '#4a5fa0',
          skyLow: '#e0a07a',
          sun: '#ffb070',
          sunPower: 3.0,
          sunDirection: [-0.45, 0.2, -0.87],
          cloud: 0.4,
          cloudDensity: 1,
          fog: 0.3,
          haze: 1.0,
          chop: 0.16,
          rain: 0,
          ridge: 0.55,
        },
      },
    ],
  },
  {
    id: 'desert',
    name: 'Red Desert',
    brief: 'Heat, dust and red stone in the north-west of Australia.',
    missions: [
      {
        id: 'dryseason',
        name: 'Dry Season',
        brief: 'Defend the airfield among the dunes',
        goal: { type: 'down', count: 50 },
        pay: 1000,
        sea: false,
        land: 'desert',
        kinds: ['dunes', 'mesa', 'dunes', 'towers'],
        gap: [40, 150],
        waves: ['vee', 'line', 'pincer', 'target', 'turn', 'ace', 'bomber'],
        key: 45,
        look: {
          deep: '#a4532c',
          shallow: '#c98a55',
          skyTop: '#2f74c4',
          skyLow: '#e3c39c',
          sun: '#fff0d0',
          sunPower: 2.8,
          sunDirection: [-0.5, 0.6, -0.6],
          cloud: 0.2,
          cloudDensity: 0.8,
          fog: 0.0,
          haze: 0.85,
          chop: 0.16,
          rain: 0,
          ridge: 0.3,
        },
      },
      {
        id: 'stone',
        name: 'Stone Country',
        brief: 'Fly the pass between the table mountains',
        goal: { type: 'reach', distance: 9000 },
        pay: 1100,
        sea: false,
        land: 'desert',
        kinds: ['mesa', 'dunes', 'towers', 'mesa'],
        gap: [0, 40],
        waves: ['tail', 'swoop', 'turn', 'target', 'pincer', 'line', 'ace'],
        key: 43,
        look: {
          deep: '#a4532c',
          shallow: '#c98a55',
          skyTop: '#2c6fc0',
          skyLow: '#dfb98f',
          sun: '#ffedc8',
          sunPower: 2.7,
          sunDirection: [0.55, 0.42, -0.7],
          cloud: 0.18,
          cloudDensity: 0.8,
          fog: 0.0,
          haze: 0.85,
          chop: 0.16,
          rain: 0,
          ridge: 0.35,
        },
      },
      {
        id: 'dust',
        name: 'Dust Storm',
        brief: 'Tanks are moving under cover of the storm',
        goal: { type: 'strike', count: 24 },
        pay: 1200,
        sea: false,
        land: 'desert',
        kinds: ['dunes', 'range', 'dunes', 'mesa'],
        gap: [40, 160],
        waves: ['target', 'turn', 'ace', 'pincer', 'line', 'bomber', 'tail'],
        key: 40,
        look: {
          deep: '#96512e',
          shallow: '#b87a4c',
          skyTop: '#b5794a',
          skyLow: '#d9a56c',
          sun: '#ffcf94',
          sunPower: 1.9,
          sunDirection: [-0.4, 0.5, -0.75],
          cloud: 0.5,
          cloudDensity: 0.8,
          fog: 0.55,
          haze: 1.45,
          chop: 0.16,
          rain: 0,
          dust: 1,
        },
      },
      {
        id: 'ironroad',
        name: 'Iron Road',
        brief: 'Stop the armored train',
        goal: { type: 'boss', boss: 'train' },
        pay: 1700,
        sea: false,
        land: 'desert',
        kinds: ['mesa', 'dunes', 'towers'],
        gap: [80, 240],
        waves: ['pincer', 'turn', 'target', 'ace', 'line', 'bomber', 'target'],
        key: 41,
        look: {
          deep: '#8f4327',
          shallow: '#bd7443',
          skyTop: '#3f4f98',
          skyLow: '#f0a070',
          sun: '#ff9d5c',
          sunPower: 3.4,
          sunDirection: [0.35, 0.17, -0.92],
          cloud: 0.26,
          cloudDensity: 0.9,
          fog: 0.04,
          haze: 0.9,
          chop: 0.16,
          rain: 0,
          ridge: 0.35,
        },
      },
    ],
  },
  {
    id: 'snow',
    name: 'Aleutian Winter',
    brief: 'Ice, snow and long nights in the far north.',
    missions: [
      {
        id: 'icewater',
        name: 'Ice Water',
        brief: 'Sink the convoy among the floes',
        goal: { type: 'strike', count: 10 },
        pay: 1300,
        sea: true,
        land: 'snow',
        kinds: ['peaks', 'twin', 'peaks'],
        gap: [70, 200],
        waves: ['vee', 'target', 'pincer', 'turn', 'ace', 'bomber', 'line'],
        key: 45,
        look: {
          deep: '#0e3346',
          shallow: '#5f9fae',
          skyTop: '#5b8fc0',
          skyLow: '#dfe8ee',
          sun: '#fff3dc',
          sunPower: 2.6,
          sunDirection: [-0.6, 0.3, -0.74],
          cloud: 0.4,
          cloudDensity: 1,
          fog: 0.15,
          haze: 1.0,
          chop: 0.3,
          rain: 0,
          ice: 1,
        },
      },
      {
        id: 'whitepass',
        name: 'White Pass',
        brief: 'Cross the mountains before the weather closes',
        goal: { type: 'reach', distance: 9800 },
        pay: 1400,
        sea: false,
        land: 'snow',
        kinds: ['peaks', 'peaks', 'range'],
        gap: [0, 30],
        waves: ['tail', 'turn', 'pincer', 'target', 'line', 'ace', 'bomber'],
        key: 43,
        look: {
          deep: '#c9d8e6',
          shallow: '#e8eff5',
          skyTop: '#2f6cb8',
          skyLow: '#d5e4f2',
          sun: '#fff1d6',
          sunPower: 2.9,
          sunDirection: [0.5, 0.36, -0.78],
          cloud: 0.3,
          cloudDensity: 1,
          fog: 0.1,
          haze: 0.9,
          chop: 0.16,
          rain: 0,
          ridge: 0.9,
        },
      },
      {
        id: 'blizzard',
        name: 'Blizzard',
        brief: 'Hold the sky above the airfield',
        goal: { type: 'down', count: 60 },
        pay: 1500,
        sea: false,
        land: 'snow',
        kinds: ['peaks', 'range'],
        gap: [60, 200],
        waves: ['pincer', 'ace', 'turn', 'line', 'target', 'bomber', 'ace'],
        key: 40,
        look: {
          deep: '#aebdca',
          shallow: '#ccd6de',
          skyTop: '#8697a6',
          skyLow: '#c3ced8',
          sun: '#dfe8ee',
          sunPower: 1.35,
          sunDirection: [-0.3, 0.6, -0.7],
          cloud: 0.7,
          cloudDensity: 1.2,
          fog: 0.6,
          haze: 1.5,
          chop: 0.16,
          rain: 0,
          snow: 1,
          ridge: 0.6,
        },
      },
      {
        id: 'northernlights',
        name: 'Northern Lights',
        brief: 'The last battleship lies under the green sky',
        goal: { type: 'boss', boss: 'battleship' },
        pay: 2500,
        sea: true,
        land: 'snow',
        kinds: ['peaks', 'range', 'twin'],
        gap: [70, 200],
        waves: ['pincer', 'ace', 'target', 'turn', 'line', 'bomber', 'target'],
        key: 41,
        look: {
          deep: '#0a2438',
          shallow: '#2f7f88',
          skyTop: '#101c3c',
          skyLow: '#3d6a86',
          sun: '#b9d4ff',
          sunPower: 1.5,
          sunDirection: [-0.35, 0.34, -0.87],
          cloud: 0.12,
          cloudDensity: 0.9,
          fog: 0.12,
          haze: 0.9,
          chop: 0.2,
          rain: 0,
          ice: 0.7,
          aurora: 1,
        },
      },
    ],
  },
];

/** Every mission, in the order in which they are flown. */
export const MISSIONS: readonly Mission[] = CAMPAIGNS.flatMap((campaign) => campaign.missions);

/** The mission being flown, or shown behind the menu. */
export const missionOf = (run: { stage: number }): Mission => MISSIONS[run.stage];

/** Campaign of a mission, from 0, and its place in that campaign. */
export const placeOf = (stage: number) => ({ campaign: Math.floor(stage / 4), place: stage % 4 });
