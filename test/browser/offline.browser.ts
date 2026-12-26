import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import '../../src/debug.ts';
import { DESKTOP, run, wait, withGame } from './open.ts';

test('the game can be installed, and plays without a connection', () =>
  withGame(DESKTOP, async ({ page, problems, stopServer }) => {
    await page.waitForFunction(() => document.querySelector('#note')?.textContent?.includes('offline'), {
      timeout: 15000,
    });
    const session = await page.createCDPSession();
    assert.deepEqual((await session.send('Page.getInstallabilityErrors')).installabilityErrors, []);
    const kept = await page.evaluate(async () => {
      const [name] = await caches.keys();
      return (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname);
    });
    const published = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(
      (f) => f.isFile() && !/\.txt$|^sw\.js$/.test(f.name),
    );
    assert.equal(kept.length, published.length, kept.join());

    await stopServer();
    await page.reload();
    await page.waitForFunction('window.__ok', { timeout: 20000 });
    await page.click('#go');
    await wait(2000);
    const state = await run(page);
    assert.equal(state.mode, 'play');
    assert.ok(state.distance > 50);
    assert.ok(
      await page.evaluate(() => [...document.fonts].every((font) => font.status === 'loaded')),
      'fonts',
    );
    assert.deepEqual(problems, []);
  }));
