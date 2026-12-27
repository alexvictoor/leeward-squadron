/* What the game offers to the browser's console and to the browser tests, as `__game`. */
import type { bombSight, dropBomb } from './game/bombs';
import type { startBoss } from './game/bosses';
import type { addCrate } from './game/crates';
import type { roll } from './game/player';
import type { damage } from './game/scoring';
import type { Game } from './game/state';
import type { win } from './game/goals';
import type { begin, visit } from './game/update';
import type { launchWave } from './game/waves';
import type { Pilot } from './input/pilot';
import type { Direction, Turn } from './input/screen';
import type { Picture } from './view/renderer';

export interface Debug {
  game: Game;
  pilot: Pilot;
  picture: Picture;
  screenState: { turn: Turn; angle: number };
  settings: { steer: string; direction: Direction };
  /** Advance by some seconds. */
  step: (dt: number) => void;
  rules: {
    begin: typeof begin;
    visit: typeof visit;
    win: typeof win;
    startBoss: typeof startBoss;
    launchWave: typeof launchWave;
    addCrate: typeof addCrate;
    damage: typeof damage;
    roll: typeof roll;
    dropBomb: typeof dropBomb;
    bombSight: typeof bombSight;
  };
}

declare global {
  interface Window {
    /** Set once the game is ready. */
    __ok?: boolean;
    __game: Debug;
  }
}
