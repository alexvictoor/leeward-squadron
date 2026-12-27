/* What wins a mission, and how far along the player is. */
import { missionOf } from './missions';
import type { Game } from './state';
import type { Enemy } from './things';

/** Distance to fly before the boss of a mission appears. */
export const BOSS_DISTANCE = 5600;

/** An enemy was destroyed, which may be what the mission is about. */
export function countTowards(game: Game, enemy: Enemy) {
  const { run } = game,
    { goal } = missionOf(run);
  const wanted = { down: 'aircraft', strike: 'ship', boss: null, reach: null }[goal.type];
  if (enemy.kind !== wanted || !('count' in goal)) return;
  run.done++;
  if (run.done >= goal.count) run.won = true;
}
