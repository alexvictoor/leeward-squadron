/* What wins a mission, and how far along the player is. */
import { type Goal, missionOf } from './missions';
import type { Game } from './state';
import type { Enemy } from './things';

/** Distance to fly before the boss of a mission appears. */
export const BOSS_DISTANCE = 5600;

/** Whether a boss follows, on the ground or on the water, that needs a way without mountains. */
export const needsRoom = (goal: Goal) =>
  goal.type === 'boss' && goal.boss !== 'flyingboat' && goal.boss !== 'heavy';

/** How much of the mission is done, from 0 to 1. */
export function progress(run: { stage: number; done: number; distance: number }): number {
  const { goal } = missionOf(run);
  const share =
    goal.type === 'boss'
      ? run.distance / BOSS_DISTANCE
      : goal.type === 'reach'
        ? run.distance / goal.distance
        : run.done / goal.count;
  return Math.min(share, 1);
}

/** An enemy was destroyed, which may be what the mission is about. */
export function countTowards(game: Game, enemy: Enemy) {
  const { run } = game,
    { goal } = missionOf(run);
  const wanted = { down: 'aircraft', strike: 'ship', boss: null, reach: null }[goal.type];
  if (enemy.kind !== wanted || !('count' in goal)) return;
  run.done++;
  if (run.done >= goal.count) win(game);
}

const SECONDS_TO_LEAVE = 4.5;

/** The goal has been reached: the enemy gives up, and the aircraft climbs out. */
export function win({ run, rounds, events }: Game) {
  if (run.won || run.mode !== 'play') return;
  run.won = true;
  run.boss = null;
  run.leaving = SECONDS_TO_LEAVE;
  rounds.length = 0;
  events.push({ type: 'notice', title: 'Mission complete', detail: 'Climbing out for home', seconds: 3.5 });
}
