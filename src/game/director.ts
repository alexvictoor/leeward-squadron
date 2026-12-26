/* Decides what comes next in a sector. */
import { startBoss } from './bosses';
import { usefulItem } from './crates';
import { difficulty } from './scoring';
import { SECTORS } from './sectors';
import type { Game } from './state';
import { launchWave } from './waves';

/** Length of a sector. Another kind of wave joins in after every stretch. */
export const SECTOR_LENGTH = 5600;
const STRETCH = 330;

export function direct(game: Game, dt: number) {
  const { run, random } = game;
  if (run.boss?.kind === 'ship') game.islands.keepClear(150);
  if (run.boss) return;
  run.distance += run.speed * dt;
  run.wave -= dt;
  const left = SECTOR_LENGTH - run.distance;
  const { waves, boss } = SECTORS[run.stage];
  if (left < 1000 && boss !== 'flyingboat') game.islands.keepClear(200);
  if (left <= 0) startBoss(game, boss);
  if (run.wave > 0 || left < 260) return;
  const known = Math.floor(run.distance / STRETCH) + 1;
  const wave = waves[Math.min(Math.floor(random() * waves.length), known)];
  const drop = random() < 0.5 ? usefulItem(game) : run.power < 2 ? 'gun' : null;
  run.wave = launchWave(game, wave, drop) / Math.min(difficulty(game), 1.9);
}
