/* Safe points: places in a mission from which it goes on after being shot down. */
import { progress } from './goals';
import { missionOf } from './missions';
import { bank } from './pay';
import type { Game } from './state';
import { callWingmen } from './wingmen';

const HALFWAY = [1 / 3, 2 / 3];
/** The second one is just before the boss. */
const BEFORE_BOSS = [1 / 2, 0.95];

/** Where the safe points of a mission are, as shares of the whole. */
export const safePoints = (run: { stage: number }) =>
  missionOf(run).goal.type === 'boss' ? BEFORE_BOSS : HALFWAY;

export function passSafePoints(game: Game) {
  const { run, career, events } = game;
  const next = safePoints(run)[run.point];
  if (run.won || next === undefined || progress(run) < next) return;
  run.point++;
  const { point, distance, done, power, score, hits } = run;
  career.safe = { mission: missionOf(run).id, point, distance, done, power, score, hits };
  const detail = run.cash ? `$${run.cash} is yours to keep` : 'You can go on from here';
  events.push({ type: 'notice', title: 'Safe point', detail, seconds: 2.2 });
  if (career.upgrades.wingmen) callWingmen(game);
  bank(game);
}
