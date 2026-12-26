import { type Command, createGame, type Game, IDLE } from '../../src/game/state';
import { begin, update } from '../../src/game/update';
import { Archipelago } from '../../src/land/archipelago';
import { createIsland } from '../../src/land/island';
import { seeded } from '../../src/math';

const shapes = (['volcano', 'range', 'twin', 'atoll', 'islets'] as const).map((kind) =>
  createIsland(kind, 1.3, 64, 0),
);

/** A run that has just started, over open sea, with nobody else around. */
export function quietGame(seed = 5): Game {
  /* Small seeds all start with a small number, so spread them out */
  const random = seeded(seed * 104729);
  const game = createGame({ random, islands: new Archipelago(shapes, random) });
  begin(game, 0);
  game.run.wave = Infinity;
  game.run.safe = 0;
  game.islands.next = Infinity;
  return game;
}

/** Let the game run, in frames of a sixtieth of a second. */
export function play(game: Game, seconds: number, command: Partial<Command> = {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++) update(game, 1 / 60, { ...IDLE, ...command });
}

/** Put a mountain with its peak straight ahead of the aircraft. */
export function mountainAhead(game: Game, distance: number, height: number) {
  const isle = game.islands.isles[0];
  game.islands.place(isle, { kinds: ['volcano'] }, 0);
  Object.assign(isle, { x: game.plane.x, z: -distance, size: 100, height, turn: 0 });
}
