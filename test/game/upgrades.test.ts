import { expect, test } from 'vitest';
import type { Upgrade } from '../../src/game/career';
import { addCrate } from '../../src/game/crates';
import { begin } from '../../src/game/update';
import { play, quietGame } from './helpers';

/** A flight with an upgrade at some level. */
function withUpgrade(upgrade: Upgrade, level: number) {
  const game = quietGame();
  game.career.upgrades[upgrade] = level;
  begin(game, 0);
  Object.assign(game.run, { wave: Infinity, safe: 0 });
  game.islands.clear();
  game.islands.next = Infinity;
  return game;
}

test('stronger armor takes more hits, and repairs fill it up', () => {
  const game = withUpgrade('armor', 2);
  expect(game.run.armor).toBe(7);
  game.run.armor = 6;
  addCrate(game, 'fix', game.plane.x, game.plane.y, -90);
  play(game, 2);
  expect(game.run.armor).toBe(7);
});
