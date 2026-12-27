import { expect, test } from 'vitest';
import { CAMPAIGNS, MISSIONS } from '../../src/game/missions';

test('there are seven campaigns, each over its own land, and every mission has a goal, pay and fitting islands', () => {
  expect(CAMPAIGNS.map((c) => c.missions[0].land)).toEqual([
    'tropic',
    'jungle',
    'desert',
    'snow',
    'coast',
    'fields',
    'town',
  ]);
  expect(MISSIONS).toHaveLength(28);
  expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(28);
  for (const campaign of CAMPAIGNS) {
    expect(campaign.missions).toHaveLength(4);
    /* The last mission of a campaign is a fight against a boss */
    expect(campaign.missions[3].goal.type).toBe('boss');
    for (const { name, goal, pay, sea, kinds, waves } of campaign.missions) {
      expect(pay, name).toBeGreaterThan(0);
      /* Low islands only make sense in water, and ships too */
      if (!sea)
        expect(
          kinds.filter((k) => k === 'atoll' || k === 'islets'),
          name,
        ).toEqual([]);
      if (!sea && goal.type === 'boss')
        expect(['carrier', 'battleship', 'flyingboat'], name).not.toContain(goal.boss);
      expect(waves.length, name).toBeGreaterThan(3);
    }
  }
});

test('there is no sea in the jungle and the desert', () => {
  const dry = MISSIONS.filter(({ land }) => land === 'jungle' || land === 'desert');
  expect(dry).toHaveLength(8);
  expect(dry.filter(({ sea }) => sea).map(({ name }) => name)).toEqual([]);
});

test('every desert mission has dunes and mountains', () => {
  for (const { land, kinds, name } of MISSIONS.filter((m) => m.land === 'desert')) {
    expect(kinds, `${land} ${name}`).toContain('dunes');
    expect(
      kinds.some((kind) => kind !== 'dunes'),
      name,
    ).toBe(true);
  }
});

test('Europe has one campaign along a coast and two over land', () => {
  const europe = CAMPAIGNS.filter(({ theatre }) => theatre === 'Europe');
  expect(europe.map(({ missions }) => missions.map(({ sea, coast }) => sea && !!coast))).toEqual([
    [true, true, true, true],
    [false, false, false, false],
    [false, false, false, false],
  ]);
});

test('the sea is on the left and the land on the right in every coast mission', () => {
  for (const { coast, name } of MISSIONS) if (coast) expect(coast.shore, name).toBeGreaterThan(0);
});
