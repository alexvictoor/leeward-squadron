/* The player's aircraft. */
import { clamp, damp } from '../math';
import { fitting } from './career';
import { CENTRE, clearSky, type Command, type Game, SEA, surface } from './state';
import { loseWingman } from './wingmen';

export function fly(game: Game, dt: number, command: Command) {
  const { plane, area, run } = game;
  const stick = run.mode === 'play' ? command : autopilot(game),
    { agility } = fitting(game.career);
  plane.vx = damp(plane.vx, stick.x * 52 * agility, 6.5, dt);
  plane.vy = damp(plane.vy, stick.y * 40 * agility, 6.5, dt);
  plane.x += plane.vx * dt;
  plane.y += plane.vy * dt;
  const x = clamp(plane.x, -area.X, area.X),
    y = clamp(plane.y, area.LOW, area.HIGH);
  if (x !== plane.x) plane.vx *= 0.4;
  if (y !== plane.y) plane.vy *= 0.4;
  plane.x = x;
  plane.y = y;
  followGround(game, dt);
}

/** Weaves gently behind the title. */
function autopilot({ plane, time }: Game) {
  const x = Math.sin(time * 0.35) * 9,
    y = CENTRE + 6 + Math.sin(time * 0.27) * 4;
  return { x: clamp((x - plane.x) * 0.06, -1, 1), y: clamp((y - plane.y) * 0.06, -1, 1) };
}

function followGround(game: Game, dt: number) {
  const { plane } = game;
  const lift = game.run.mode === 'play' ? 24 : 60;
  const ahead = Math.max(surface(game, plane.x, -14), surface(game, plane.x, -28));
  if (ahead > SEA + 1 && plane.y < ahead + 7) plane.y += Math.min(ahead + 7 - plane.y, lift * dt);
  const floor = surface(game, plane.x, 0) + 2.2;
  if (plane.y >= floor) return;
  const { armor } = game.run;
  hurt(game);
  if (game.run.armor < armor) game.events.push({ type: 'scraped', x: plane.x, y: floor });
  plane.y = floor;
  plane.vy = Math.max(plane.vy, 22);
}

/** Take one hit. */
export function hurt(game: Game) {
  const { run, plane, events } = game;
  if (run.mode !== 'play' || run.won || run.safe > 0 || run.roll > 0) return;
  run.armor--;
  run.hits++;
  run.safe = 1.8;
  run.chain = 0;
  loseWingman(game);
  events.push({ type: 'hurt' });
  if (run.armor > 0) return;
  run.mode = 'dying';
  run.over = 2.6;
  plane.fall = 0;
  events.push({ type: 'downed' });
}

/** Nothing can be done any more but watch the aircraft go down. */
export function goDown(game: Game, dt: number) {
  const { run, plane, events } = game;
  run.over -= dt;
  plane.fall! += dt;
  if (run.over > 0) return;
  run.mode = 'over';
  run.lost = run.cash;
  run.cash = 0;
  run.best = Math.max(run.best, run.score);
  plane.fall = undefined;
  clearSky(game);
  events.push({ type: 'ended' });
}

const ROLL_COST = 50;
const ROLL_SECONDS = 0.95;

/** Start a barrel roll, during which nothing can touch the aircraft. */
export function roll({ run, plane, events }: Game) {
  if (run.mode !== 'play' || run.roll > 0) return;
  if (run.stunt < ROLL_COST) {
    events.push({ type: 'notice', title: 'Roll needs half a bar', seconds: 1 });
    return;
  }
  run.stunt -= ROLL_COST;
  run.roll = 1;
  run.rollDir = plane.vx < 0 ? -1 : 1;
  events.push({ type: 'rolled' });
}

export function restoreRoll({ run, career }: Game, dt: number) {
  run.roll = Math.max(0, run.roll - dt / ROLL_SECONDS);
  run.stunt = Math.min(100, run.stunt + fitting(career).stunt * dt);
}
