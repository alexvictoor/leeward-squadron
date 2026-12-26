/* What hits do to enemies, and what destroying them is worth. */
import { between } from '../math';
import type { Game } from './state';
import { type Enemy, goingDown } from './things';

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
  events.push({ type: 'destroyed', x, y, z, what: enemy.r > 4 ? 'large' : 'small' });
  enemy.fall = 0;
  enemy.sink = 2;
  enemy.spin = between(random, 2, 6) * (random() < 0.5 ? 1 : -1);
}
