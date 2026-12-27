/* What hits do to enemies, and what destroying them is worth. */
import { between } from '../math';
import { countTowards } from './goals';
import type { Game } from './state';
import { addCrate, usefulItem } from './crates';
import { type Enemy, goingDown, type Team } from './things';

/** Everything scores this many times its value, for ten enemies in a row without being hit. */
export const multiplier = ({ run }: Game) => 1 + Math.floor(run.chain / 10);
const LONGEST_CHAIN = 90;

export function damage(game: Game, enemy: Enemy, amount: number) {
  if (goingDown(enemy)) return;
  enemy.hp -= amount;
  enemy.flash = 1;
  if (enemy.hp <= 0) destroy(game, enemy);
}

function destroy(game: Game, enemy: Enemy) {
  const { run, events, random } = game;
  run.chain = Math.min(run.chain + 1, LONGEST_CHAIN);
  run.score += enemy.score * multiplier(game);
  const { x, y, z } = enemy;
  countTowards(game, enemy);
  if (enemy.boss) winSector(game);
  if (enemy.kind === 'ship') {
    enemy.sinking = 0;
    events.push({ type: 'destroyed', x, y, z, ship: true, size: enemy.boss ? 'boss' : 'large' });
    if (!enemy.boss && random() < 0.6) addCrate(game, usefulItem(game), x, game.plane.y, -190);
    return;
  }
  if (enemy.team) scoreTeam(game, enemy, enemy.team);
  events.push({
    type: 'destroyed',
    x,
    y,
    z,
    ship: false,
    size: enemy.boss ? 'boss' : enemy.r > 4 ? 'large' : 'small',
  });
  enemy.fall = 0;
  enemy.sink = 2;
  enemy.spin = between(random, 2, 6) * (random() < 0.5 ? 1 : -1);
}

function scoreTeam(game: Game, { x, y, z }: Enemy, team: Team) {
  team.left--;
  team.destroyed++;
  if (team.left > 0 || team.destroyed < team.size) return;
  if (team.size > 1) game.run.score += 500 * multiplier(game);
  if (team.drop) addCrate(game, team.drop, x, y, z);
}

/** 1 in the first sector, and more in each one after it. */
export const difficulty = ({ run }: Game) => 1 + run.stage * 0.14 + run.loop * 0.4;

function winSector({ run, rounds, events }: Game) {
  run.boss = null;
  run.leaving = 5.5;
  rounds.length = 0;
  events.push({
    type: 'notice',
    title: 'Sector clear',
    detail: 'Climbing out to the next one',
    seconds: 3.5,
  });
}
