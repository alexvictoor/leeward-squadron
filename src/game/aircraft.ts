/* Enemy aircraft. */
import { between, clamp, damp, lerp } from '../math';
import { fan } from './gunnery';
import type { Path } from './paths';
import { hurt } from './player';
import { damage, difficulty } from './scoring';
import { type Game, surface } from './state';
import type { Aircraft, AircraftType, Team } from './things';

const TYPES: Record<AircraftType, { hp: number; r: number; score: number }> = {
  zero: { hp: 4, r: 3.4, score: 100 },
  green: { hp: 7, r: 3.4, score: 160 },
  ace: { hp: 36, r: 3.6, score: 900 },
  bomber: { hp: 52, r: 7, score: 800 },
  flyingboat: { hp: 1300, r: 11, score: 8000 },
  heavy: { hp: 1300, r: 11, score: 8000 },
};

const UNPLACED = -999;

export function addAircraft(
  game: Game,
  type: AircraftType,
  path: Path,
  { delay = 0, team }: { delay?: number; team?: Team } = {},
): Aircraft {
  const aircraft: Aircraft = {
    kind: 'aircraft',
    type,
    ...TYPES[type],
    path,
    team,
    x: 0,
    y: 0,
    z: UNPLACED,
    vx: 0,
    vy: 0,
    t: -delay,
    flash: 0,
    sink: 0,
    spin: 0,
    yaw: 0,
    pitch: 0,
    bank: 0,
    chase: { x: 0, y: 0 },
    reload: between(game.random, 0.3, 1.2),
    bursts: 0,
  };
  /* Bosses set their own strength */
  if (type !== 'zero' && type !== 'flyingboat' && type !== 'heavy')
    aircraft.hp *= lerp(1, difficulty(game), 0.5);
  if (team) {
    team.size++;
    team.left++;
  }
  game.things.push(aircraft);
  return aircraft;
}

export function stepAircraft(game: Game, e: Aircraft, dt: number) {
  if (e.fall !== undefined) {
    fall(game, e, dt);
    return;
  }
  e.t += dt;
  if (e.t < 0) return;
  const place = e.path(e.t);
  if (!place) {
    if (e.team) e.team.left--;
    e.gone = true;
    return;
  }
  const z = place[2];
  let [x, height] = place;
  if (e.type === 'ace') {
    const { chase } = e,
      { plane } = game;
    if (z < -20) {
      chase.x = damp(chase.x, plane.x - x * 0.6, 0.9, dt);
      chase.y = damp(chase.y, plane.y - height, 0.9, dt);
    }
    x += chase.x * 0.7;
    height += chase.y * 0.8;
  }
  const y = Math.max(height, surface(game, x, z) + 7, surface(game, x, z + 25) + 6);
  const first = e.z === UNPLACED;
  /* A jump means that it has only just appeared, so it says nothing about speed */
  if (Math.abs(z - e.z) < 60) {
    const k = Math.min(1, dt * 14),
      vz = (z - e.z) / dt;
    e.vx = lerp(e.vx, (x - e.x) / dt, k);
    e.vy = lerp(e.vy, (y - e.y) / dt, k);
    e.vz = lerp(e.vz ?? vz, vz, k);
  }
  Object.assign(e, { x, y, z });
  pointNose(e, first, dt);
  if (game.run.mode === 'play') shoot(game, e, dt);
  collide(game, e);
}

/** The nose follows the way through the air, which itself moves past at the player's speed. */
function pointNose(e: Aircraft, first: boolean, dt: number) {
  const wx = e.vx,
    wz = (e.vz ?? -20) - 82;
  const heading = Math.atan2(-wx, -wz);
  const turn = Math.atan2(Math.sin(heading - e.yaw), Math.cos(heading - e.yaw));
  e.yaw = first ? heading : e.yaw + turn * Math.min(1, dt * 8);
  e.pitch = damp(e.pitch, Math.atan2(e.vy, Math.hypot(wx, wz)), 6, dt);
  e.bank = damp(e.bank, clamp(turn * 6 - wx * 0.006 * Math.cos(e.yaw), -1.25, 1.25), 5, dt);
}

function shoot(game: Game, e: Aircraft, dt: number) {
  e.reload -= dt;
  if (e.reload > 0) return;
  e.reload = 0.3;
  const { random, plane } = game,
    hard = difficulty(game);
  if (e.type === 'bomber') {
    if (e.z <= -260) return;
    e.bursts++;
    fan(game, [e.x, e.y + 2, e.z + 6], { rounds: e.bursts % 3 ? 2 : 4, spread: 0.08, speed: 74 + hard * 6 });
    e.reload = 0.95 / Math.sqrt(hard);
    return;
  }
  const facing = (e.vz ?? 0) > 12 && Math.abs(e.x - plane.x) < 90;
  if (!facing || e.z >= -85 || e.z <= -330) return;
  if (e.type === 'ace') {
    e.bursts++;
    fan(game, [e.x, e.y, e.z + 4], { rounds: 2, spread: 0.05, speed: 190 });
    e.reload = e.bursts % 4 ? 0.15 : 0.9;
    return;
  }
  fan(game, [e.x, e.y, e.z + 4], { rounds: 1, spread: 0, speed: 165 + 10 * hard });
  e.reload = between(random, 0.7, 1.7) / hard;
}

function collide(game: Game, e: Aircraft) {
  const { run, plane } = game;
  if (run.mode !== 'play' || run.safe > 0 || run.roll > 0) return;
  if (Math.abs(e.z) >= 5 || Math.hypot(plane.x - e.x, plane.y - e.y) >= e.r + 0.6) return;
  hurt(game);
  damage(game, e, 14);
}

function fall(game: Game, e: Aircraft, dt: number) {
  e.fall! += dt;
  e.sink -= 34 * dt;
  e.vx *= 1 - dt * 0.4;
  e.vz = damp(e.vz ?? 0, game.run.speed * 0.4, 0.8, dt);
  e.x += e.vx * dt;
  e.y += e.sink * dt;
  e.z += e.vz * dt;
  const ground = surface(game, e.x, e.z);
  if (e.y < ground) {
    game.events.push({
      type: 'crashed',
      x: e.x,
      y: ground,
      z: e.z,
      land: game.islands.groundAt(e.x, e.z) > 0,
      large: e.r > 5,
    });
    e.gone = true;
  } else if (e.z > 25) e.gone = true;
}
