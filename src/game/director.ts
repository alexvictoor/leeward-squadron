/* Decides what comes next in a mission. */
import { startBoss } from './bosses';
import { usefulItem } from './crates';
import { difficulty } from './scoring';
import { BOSS_DISTANCE, needsRoom, win } from './goals';
import { missionOf } from './missions';
import type { Game } from './state';
import { launchWave } from './waves';

/** Distance before a large boss without new mountains, so that the last one has passed when it comes. */
const ROOM = 1500;

/** Another kind of wave joins in after every stretch. */
const STRETCH = 330;

export function direct(game: Game, dt: number) {
  const { run, random } = game;
  if (run.boss?.kind === 'ship') game.islands.keepClear(150);
  if (run.boss) return;
  run.distance += run.speed * dt;
  run.wave -= dt;
  const { waves, goal } = missionOf(run);
  const left = goal.type === 'boss' ? BOSS_DISTANCE - run.distance : Infinity;
  if (goal.type === 'boss') {
    if (left < ROOM && needsRoom(goal)) game.islands.keepClear(200);
    if (left <= 0) startBoss(game, goal.boss);
  }
  if (goal.type === 'reach' && run.distance >= goal.distance) win(game);
  if (run.wave > 0 || left < 260) return;
  const known = Math.floor(run.distance / STRETCH) + 1;
  /* Targets come at least every other time to whoever is sent for them */
  const due = goal.type === 'strike' && ++run.waves % 2 === 1;
  const wave = due ? 'target' : waves[Math.min(Math.floor(random() * waves.length), known)];
  const drop = random() < 0.5 ? usefulItem(game) : run.power < 2 ? 'gun' : null;
  run.wave = launchWave(game, wave, drop) / Math.min(difficulty(game), 1.9);
}
