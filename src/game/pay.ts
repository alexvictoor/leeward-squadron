/* Turns what happened in a mission into money and medals. */
import type { Medal } from './career';
import { missionOf } from './missions';
import type { Game } from './state';

const BONUS: Record<Medal, number> = { bronze: 1, silver: 1.25, gold: 1.5 };

const medalFor = (hits: number): Medal => (hits <= 1 ? 'gold' : hits <= 3 ? 'silver' : 'bronze');

/** Move what was earned so far to where it cannot be lost. */
export function bank({ run, career, events }: Game) {
  career.money += run.cash;
  run.cash = 0;
  events.push({ type: 'saved' });
}

export function collectPay(game: Game) {
  const { run, career } = game,
    { id, pay } = missionOf(run);
  const medal = medalFor(run.hits),
    before = career.medals[id];
  run.result = { medal, cash: run.cash, pay: Math.round((pay * BONUS[medal]) / (before ? 3 : 1)) };
  if (!before || BONUS[medal] > BONUS[before]) career.medals[id] = medal;
  career.money += run.result.pay;
  career.safe = null;
  run.best = Math.max(run.best, run.score);
  bank(game);
}
