import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'puppeteer-core';
import '../../src/debug.ts';
import { DESKTOP, plane, quiet, run, wait, withGame } from './open.ts';

const mode = async (page: Page) => (await run(page)).mode;
const hold = async (page: Page, key: 'ArrowUp' | 'KeyD' | 'Space', ms: number) => {
  await page.keyboard.down(key);
  await wait(ms);
  await page.keyboard.up(key);
};

test('mouse and keys steer', () =>
  withGame(DESKTOP, async ({ page, problems }) => {
    await page.click('#go');
    await wait(300);
    await quiet(page);
    await page.mouse.move(900, 200);
    await page.mouse.move(1000, 150);
    await wait(1400);
    const a = await plane(page);
    assert.ok(a.x > 20 && a.y > 0, JSON.stringify(a));
    await page.mouse.move(300, 600);
    await wait(1400);
    const b = await plane(page);
    assert.ok(b.x < -20 && b.y < -35, JSON.stringify(b));
    await hold(page, 'ArrowUp', 500);
    await hold(page, 'KeyD', 500);
    const c = await plane(page);
    assert.ok(c.y > b.y + 8 && c.x > b.x + 8, JSON.stringify(c));
    assert.deepEqual(problems, []);
  }));

test('guns, crates, bombs, pause and losing work together', () =>
  withGame(DESKTOP, async ({ page, problems }) => {
    await page.click('#go');
    await wait(300);
    await quiet(page);
    await page.evaluate(() => {
      const { game, rules } = window.__game;
      game.run.safe = Infinity;
      rules.launchWave(game, 'vee', null);
    });
    await wait(900);
    await hold(page, 'Space', 2600);
    assert.ok((await run(page)).score >= 100, 'guns score');

    await quiet(page);
    await page.evaluate(() => {
      const { game, rules } = window.__game;
      game.run.armor = 2;
      rules.addCrate(game, 'fix', game.plane.x + 5, game.plane.y, -90);
    });
    await wait(2300);
    assert.equal((await run(page)).armor, 4);

    await page.evaluate(() => {
      const { game, rules } = window.__game;
      rules.launchWave(game, 'target', null);
      const ship = game.things.find((t) => t.kind === 'ship')!;
      Object.assign(ship, { x: game.plane.x + 4, z: -330, vx: 0, vz: 0, reload: 99 });
    });
    await page.waitForFunction(() => window.__game.rules.bombSight(window.__game.game).ship !== null, {
      polling: 'raf',
      timeout: 4000,
    });
    await page.keyboard.press('KeyF');
    await wait(1500);
    assert.ok((await run(page)).score >= 1200, 'the bomb sinks the ship');

    await page.keyboard.press('KeyP');
    assert.equal(await mode(page), 'pause');
    assert.equal(await page.$eval('#go', (e) => e.textContent), 'Resume');
    await page.keyboard.press('KeyP');
    await wait(200);
    assert.equal(await mode(page), 'play');

    await quiet(page);
    await page.evaluate(() => {
      const { game } = window.__game;
      game.run.armor = 1;
      game.rounds.push({ x: game.plane.x, y: game.plane.y, z: -10, vx: 0, vy: 0, vz: 60, size: 2 });
    });
    await wait(3800);
    assert.equal(await mode(page), 'over');
    assert.match((await page.$eval('#go', (e) => e.textContent)) ?? '', /Fly again from Lagoon Morning/);
    assert.ok(
      Number(await page.evaluate(() => localStorage.getItem('leeward.best'))) > 0,
      'the best score is saved',
    );
    await page.click('#go');
    await wait(300);
    assert.equal(await mode(page), 'play');
    assert.deepEqual(problems, []);
  }));
