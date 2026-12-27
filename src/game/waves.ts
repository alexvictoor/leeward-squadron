/* Groups of enemies. Each kind of wave returns the seconds to wait before the next one. */
import { between, clamp, lerp } from '../math';
import { addAircraft } from './aircraft';
import { usefulItem } from './crates';
import { cross, dive, headOn, heavy, overtake } from './paths';
import { launchDestroyer } from './ships';
import type { Game } from './state';
import { type Item, newTeam, type Team } from './things';

export const WAVES = ['vee', 'tail', 'swoop', 'pincer', 'turn', 'line', 'bomber', 'ace', 'target'] as const;
export type Wave = (typeof WAVES)[number];

export const launchWave = (game: Game, wave: Wave, drop: Item | null): number =>
  LAUNCH[wave](game, newTeam(drop));

/** A height within `reach` of the player's. */
const heightNear = ({ plane, area, random }: Game, reach: number) =>
  clamp(plane.y + between(random, -reach, reach), area.LOW + 8, area.HIGH);

const LAUNCH: Record<Wave, (game: Game, team: Team) => number> = {
  /* An arrowhead, straight at the player */
  vee(game, team) {
    const { random, plane, area } = game;
    const x = clamp(plane.x + between(random, -16, 16), -area.X, area.X) * 0.8,
      y = heightNear(game, 9);
    const weave = between(random, 3, 8),
      speed = between(random, 105, 122),
      wings = area.portrait ? 1 : 2;
    for (let i = -wings; i <= wings; i++) {
      const back = Math.abs(i);
      addAircraft(game, 'zero', headOn(x + i * 11, y + back * 2, weave, speed), { delay: back * 0.22, team });
    }
    return 3;
  },
  /* Three that dive past from behind */
  tail(game, team) {
    const x = game.plane.x * 0.5,
      y = heightNear(game, 8);
    for (let i = 0; i < 3; i++)
      addAircraft(game, 'zero', dive(x + (i - 1) * 14, y, 74 + i * 14, 6.5, i * 2.1), {
        delay: i * 0.5,
        team,
      });
    return 4.6;
  },
  /* A string of five across the view */
  swoop(game, team) {
    const side = game.random() < 0.5 ? 1 : -1,
      y = heightNear(game, 8);
    for (let i = 0; i < 5; i++) addAircraft(game, 'zero', cross(side, y, 5.4), { delay: i * 0.4, team });
    return 3.4;
  },
  /* Two strings that cross each other */
  pincer(game, team) {
    const y = heightNear(game, 6);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++)
        addAircraft(game, 'zero', cross(side, y + side * 7, 5.6), { delay: i * 0.5, team });
    return 4;
  },
  /* Two pairs that overtake, wheel round and come back */
  turn(game, team) {
    const y = heightNear(game, 7);
    for (const side of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const path = overtake(game.plane.x * 0.6 + side * (12 + i * 9), side, y + i * 5);
        addAircraft(game, 'green', path, { delay: i * 0.5, team });
      }
    return 4.6;
  },
  /* A wide line abreast */
  line(game, team) {
    const count = game.area.portrait ? 4 : 6,
      y = heightNear(game, 8);
    for (let i = 0; i < count; i++) {
      const x = lerp(-1, 1, i / (count - 1)) * game.area.X * 1.1,
        odd = i % 2;
      addAircraft(game, odd ? 'green' : 'zero', headOn(x, y + odd * 7, 3, 108, i), { delay: i * 0.2, team });
    }
    return 3.6;
  },
  bomber(game) {
    addAircraft(game, 'bomber', heavy(game.plane.x * 0.5, heightNear(game, 7), 12), {
      team: newTeam(usefulItem(game)),
    });
    return 5;
  },
  ace(game) {
    const side = game.random() < 0.5 ? 1 : -1;
    const path = overtake(game.plane.x * 0.5 - side * 14, side, heightNear(game, 5), 3);
    addAircraft(game, 'ace', path, { team: newTeam('gun') });
    return 5.5;
  },
  /* Without room there is no ship, and the next wave comes at once */
  target: (game) => (launchDestroyer(game) ? 2.8 : 0.4),
};
