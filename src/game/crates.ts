/* Crates on parachutes, dropped by destroyed waves. */
import { clamp, damp } from '../math';
import { fitting } from './career';
import { type Game, surface } from './state';
import type { Crate, Item } from './things';
import { callWingmen } from './wingmen';

const SCORE = 250;
const DRIFT = 62;

export function addCrate({ things, area }: Game, item: Item, x: number, y: number, z: number) {
  things.push({
    kind: 'crate',
    item,
    x: clamp(x, -area.X + 4, area.X - 4),
    y: clamp(y, area.LOW + 6, area.HIGH - 2),
    z: Math.min(z, -70),
    t: 0,
  });
}

export function stepCrate(game: Game, crate: Crate, dt: number) {
  const { plane, run } = game;
  crate.t += dt;
  crate.z += DRIFT * dt;
  crate.y = Math.max(crate.y - 1.2 * dt, surface(game, crate.x, crate.z) + 8);
  if (crate.z > -60) {
    /* Close to the player, it drifts over a little */
    crate.x = damp(crate.x, plane.x, 1.1, dt);
    crate.y = damp(crate.y, plane.y, 1.1, dt);
  }
  const caught = Math.abs(crate.z) < 4 && Math.hypot(plane.x - crate.x, plane.y - crate.y) < 7.5;
  if (caught && run.mode === 'play') collect(game, crate.item);
  if ((caught && run.mode === 'play') || crate.z > 14) crate.gone = true;
}

const EFFECTS: Record<Item, (game: Game) => [title: string, detail?: string]> = {
  gun({ run }) {
    run.power = Math.min(4, run.power + 1);
    return [run.power === 4 ? 'Full guns' : 'More guns'];
  },
  fix({ run, career }) {
    run.armor = Math.min(fitting(career).armor, run.armor + 2);
    return ['Repaired'];
  },
  bomb({ run, career }) {
    run.bombs = Math.min(fitting(career).bombs + 2, run.bombs + 3);
    return ['Bombs loaded'];
  },
  wing(game) {
    callWingmen(game);
    return ['Wingmen on station', 'They stay until you are hit'];
  },
};

function collect(game: Game, item: Item) {
  const { run, events } = game;
  const [title, detail] = EFFECTS[item](game);
  run.score += SCORE;
  events.push({ type: 'collected' }, { type: 'notice', title, detail, seconds: detail ? 1.8 : 1.2 });
}

/** What to drop: more often than not, something that the player is short of. */
export function usefulItem({ run, wingmen, random }: Game): Item {
  if (run.armor < 3 && random() < 0.6) return 'fix';
  if (run.power < 4 && random() < 0.55) return 'gun';
  if (!wingmen.some((w) => w.on) && random() < 0.5) return 'wing';
  return random() < 0.5 ? 'fix' : 'bomb';
}
