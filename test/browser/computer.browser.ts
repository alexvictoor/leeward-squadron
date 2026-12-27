import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'puppeteer-core';
import '../../src/debug.ts';
import type { Career } from '../../src/game/career.ts';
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

const text = (page: Page, selector: string) => page.$eval(selector, (e) => e.textContent ?? '');
const career = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('leeward.career') ?? 'null') as Career);

test('money, safe points and upgrades last after the page is closed', () =>
  withGame(DESKTOP, async ({ page, problems }) => {
    await page.click('#go');
    await wait(300);
    await quiet(page);
    await page.evaluate(() => Object.assign(window.__game.game.run, { cash: 950, done: 12 }));
    await wait(300);
    const saved = await career(page);
    assert.equal(saved.money, 950);
    assert.equal(saved.safe?.done, 12);

    await page.reload();
    await page.waitForFunction('window.__ok');
    assert.equal(await text(page, '#money'), '$950');
    await page.click('#toShop');
    await page.click('[data-buy=armor]');
    assert.equal(await text(page, '#money'), '$50');
    assert.equal(await page.$eval('[data-buy=armor]', (e) => (e as HTMLButtonElement).disabled), true);
    await page.keyboard.press('Escape');
    assert.equal(await text(page, '#go'), 'Continue');
    await page.keyboard.press('Enter');
    await wait(400);
    const { mode, done, armor } = await run(page);
    assert.deepEqual({ mode, done, armor }, { mode: 'play', done: 12, armor: 6 });
    assert.equal((await page.$$('#pips i')).length, 6);
    assert.equal((await career(page)).upgrades.armor, 1);
    assert.deepEqual(problems, []);
  }));

test('winning a mission leads to the report, and on to the next one', () =>
  withGame(DESKTOP, async ({ page, problems }) => {
    await page.click('#go');
    await wait(300);
    await quiet(page);
    await page.evaluate(() => window.__game.rules.win(window.__game.game));
    await page.waitForFunction(() => window.__game.game.run.mode === 'won', { timeout: 9000 });
    await wait(200);
    assert.equal(await text(page, '#ttl'), 'Mission complete');
    assert.equal((await career(page)).medals.lagoon, 'gold');

    await page.click('#toMap');
    assert.equal(await text(page, '#ttl'), 'The Misty Slot');
    await page.click('.tabs button:nth-child(4)');
    await wait(200);
    assert.equal(await page.$eval('#go', (e) => (e as HTMLButtonElement).disabled), true, 'locked');
    await page.keyboard.press('Enter');
    await wait(200);
    assert.equal((await run(page)).mode, 'title');
    await page.click('#home');
    await page.click('#go');
    await wait(300);
    const { mode, stage } = await run(page);
    assert.deepEqual({ mode, stage }, { mode: 'play', stage: 1 });
    assert.deepEqual(problems, []);
  }));

for (const [from, to] of [
  [0, 9],
  [10, 18],
  [19, 27],
])
  test(`missions ${from} to ${to} can be drawn`, () =>
    withGame(DESKTOP, async ({ page, problems }) => {
      for (let stage = from; stage <= to; stage++) {
        await page.evaluate((stage) => {
          const { game, rules, step } = window.__game;
          rules.begin(game, stage);
          game.run.safe = Infinity;
          for (let i = 0; i < 120; i++) step(0.05);
        }, stage);
        await wait(150);
      }
      assert.deepEqual(problems, []);
    }));
