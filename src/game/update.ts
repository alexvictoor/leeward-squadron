/* The course of a run, one frame at a time. */
import { damp } from '../math';
import { fitting } from './career';
import { stepAircraft } from './aircraft';
import { loadBombs, stepBomb } from './bombs';
import { stepBoss } from './bosses';
import { moveRounds, moveTracers } from './bullets';
import { stepCrate } from './crates';
import { direct } from './director';
import { findTarget, fireGuns } from './guns';
import { fly, goDown, restoreRoll } from './player';
import { BOSS_DISTANCE, needsRoom } from './goals';
import { missionOf } from './missions';
import { collectPay } from './pay';
import { clearSky, type Command, type Game } from './state';
import { passSafePoints } from './safe';
import { stepShell } from './shells';
import { stepShip } from './ships';
import { isEnemy, type Thing } from './things';
import { callWingmen, moveWingmen } from './wingmen';

const CRUISE_SPEED = 82;
const BOSS_SPEED = 34;

/** Fly a mission from its beginning. */
export function begin(game: Game, stage: number) {
  game.career.safe = null;
  takeOff(game, stage);
}

function takeOff(game: Game, stage: number) {
  if (game.run.stage !== stage || game.run.mode !== 'title') visit(game, stage);
  Object.assign(game.run, {
    mode: 'play',
    done: 0,
    cash: 0,
    point: 0,
    hits: 0,
    result: null,
    won: false,
    waves: 0,
    distance: 0,
    score: 0,
    chain: 0,
    leaving: 0,
    armor: fitting(game.career).armor,
    power: 1,
    bombs: fitting(game.career).bombs,
    bombWait: 0,
    loading: 0,
    stunt: 100,
    roll: 0,
    safe: 2,
    wave: 2,
  });
  clearSky(game);
  for (const w of game.wingmen) w.on = false;
  if (game.career.upgrades.wingmen) callWingmen(game);
  Object.assign(game.plane, { vx: 0, vy: 0, fall: undefined });
  enter(game, stage);
}

/** Go on from the last safe point of the mission, or from its beginning if there is none. */
export function flyAgain(game: Game) {
  const { run, career } = game,
    { safe } = career;
  takeOff(game, run.stage);
  if (safe?.mission !== missionOf(run).id) return;
  const { mission: _, ...rest } = safe;
  Object.assign(run, rest);
}

function leave(game: Game, dt: number) {
  const { run } = game;
  run.leaving -= dt;
  if (run.leaving > 0) return;
  run.mode = 'won';
  collectPay(game);
  clearSky(game);
  game.events.push({ type: 'finished' });
}

function enter({ run, career, events }: Game, stage: number) {
  run.stage = stage;
  run.loop = career.tour;
  const { name, brief } = missionOf(run);
  events.push({ type: 'notice', title: name, detail: brief, seconds: 2.8 });
}

export function pause({ run }: Game) {
  if (run.mode === 'play') run.mode = 'pause';
}

export function resume({ run }: Game) {
  if (run.mode === 'pause') run.mode = 'play';
}

export function update(game: Game, dt: number, command: Command) {
  const { run } = game;
  if (run.mode === 'pause') return;
  game.time += dt;
  run.speed = damp(run.speed, run.boss?.kind === 'ship' ? BOSS_SPEED : CRUISE_SPEED, 0.9, dt);
  if (run.mode === 'play') {
    if (run.leaving > 0) leave(game, dt);
    else direct(game, dt);
    passSafePoints(game);
  }
  game.islands.update(dt, run.speed, missionOf(run));
  if (run.mode === 'dying') goDown(game, dt);
  else fly(game, dt, command);
  run.safe = Math.max(0, run.safe - dt);
  restoreRoll(game, dt);
  if (run.mode === 'play') loadBombs(game, dt);
  findTarget(game);
  fireGuns(game, dt, command);
  moveTracers(game, dt);
  moveThings(game, dt);
  moveRounds(game, dt);
  moveWingmen(game, dt);
}

function stepThing(game: Game, thing: Thing, dt: number) {
  if (isEnemy(thing)) thing.flash = Math.max(0, thing.flash - dt * 12);
  if (thing === game.run.boss) {
    thing.t += dt;
    return stepBoss(game, thing, dt);
  }
  switch (thing.kind) {
    case 'aircraft':
      return stepAircraft(game, thing, dt);
    case 'ship':
      return stepShip(game, thing, dt);
    case 'crate':
      return stepCrate(game, thing, dt);
    case 'bomb':
      return stepBomb(game, thing, dt);
    case 'shell':
      return stepShell(game, thing, dt);
  }
}

function moveThings(game: Game, dt: number) {
  const { things } = game;
  /* Things can add others while they move, and those join in at once */
  for (let i = 0; i < things.length; i++) stepThing(game, things[i], dt);
  for (let i = things.length - 1; i >= 0; i--) if (things[i].gone) things.splice(i, 1);
}

/** Show the land of a mission, behind the menu or to fly over it. */
export function visit(game: Game, stage: number) {
  const { run, islands, plane } = game,
    { safe } = game.career;
  clearSky(game);
  Object.assign(run, { mode: 'title', stage, roll: 0, won: false, leaving: 0 });
  plane.fall = undefined;
  const { id, goal } = missionOf(run);
  islands.arrange(missionOf(run));
  if (safe?.mission === id && needsRoom(goal)) islands.clearAfter(BOSS_DISTANCE - safe.distance);
  game.events.push({ type: 'mission' });
}
