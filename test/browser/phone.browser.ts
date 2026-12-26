import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'puppeteer-core';
import '../../src/debug.ts';
import { PHONE, PHONE_ON_ITS_SIDE, plane, quiet, run, wait, withGame } from './open.ts';

/** Pretend to hold the phone: the browser reports `pose(lean, pitch)` for a phone turned by `angle`. */
async function hand(page: Page, angle: number) {
  await page.evaluate((angle) => {
    const D = Math.PI / 180;
    Object.defineProperty(screen.orientation, 'angle', {
      configurable: true,
      get: () => (window as any).systemAngle ?? 0,
    });
    (window as any).pose = (lean: number, pitch: number) => {
      const r = -Math.sin(lean * D),
        c = Math.cos(lean * D),
        up = c * Math.sin(pitch * D),
        z = c * Math.cos(pitch * D),
        a = angle * D;
      const x = r * Math.cos(a) + up * Math.sin(a),
        y = up * Math.cos(a) - r * Math.sin(a);
      (window as any).held = { beta: Math.asin(y) / D, gamma: Math.atan2(-x, z) / D };
    };
    (window as any).pose(3, 45);
    setInterval(
      () => dispatchEvent(new DeviceOrientationEvent('deviceorientation', (window as any).held)),
      16,
    );
  }, angle);
}
const pose = async (page: Page, lean: number, pitch: number) => {
  await page.evaluate((l, p) => (window as any).pose(l, p), lean, pitch);
  await wait(1700);
  return plane(page);
};
const drag = async (page: Page, from: [number, number], to: [number, number]) => {
  const session = await page.createCDPSession();
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [{ x: from[0], y: from[1] }]);
  for (let i = 1; i <= 10; i++) {
    await send('touchMove', [
      { x: from[0] + ((to[0] - from[0]) * i) / 10, y: from[1] + ((to[1] - from[1]) * i) / 10 },
    ]);
    await wait(20);
  }
  await wait(700);
  await send('touchEnd', []);
};

async function checkTilt(page: Page) {
  await page.tap('#go');
  await wait(900);
  await quiet(page);
  const centre = await plane(page);
  assert.ok(Math.abs(centre.x) < 3 && Math.abs(centre.y + 20) < 3, JSON.stringify(centre));
  assert.ok((await pose(page, 28, 45)).x > 20, 'lean right');
  assert.ok((await pose(page, -22, 45)).x < -8, 'lean left');
  assert.ok((await pose(page, 3, 25)).y < -40, 'tip forward');
  assert.ok((await pose(page, 3, 66)).y > 0, 'tip back');
}

for (const [name, viewport, angle] of [
  ['upright', PHONE, 0],
  ['on its side', PHONE_ON_ITS_SIDE, 90],
] as const)
  test(`tilt and buttons work with the phone ${name}`, () =>
    withGame(viewport, async ({ page, problems }) => {
      await page.evaluate((angle) => ((window as any).systemAngle = angle), angle);
      await hand(page, angle);
      await page.evaluate(() => dispatchEvent(new Event('resize')));
      await checkTilt(page);
      await page.tap('[data-a=bomb]');
      await page.tap('[data-a=loop]');
      const { bombs, roll } = await run(page);
      assert.equal(bombs, 2);
      assert.ok(roll > 0);
      const overlap = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const hit = (a: DOMRect, b: DOMRect) =>
          a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
        return (
          hit(box('#bl'), box('#touch')) || hit(box('#tl'), box('#tr')) || hit(box('#tr'), box('#menuBtn'))
        );
      });
      assert.equal(overlap, false);
      assert.deepEqual(problems, []);
    }));

test('dragging steers when tilt is off', () =>
  withGame(PHONE, async ({ page, problems }) => {
    await page.tap('#str');
    await page.tap('#str');
    assert.equal(await page.$eval('#str', (e) => e.textContent), 'Steer: drag');
    await page.tap('#go');
    await wait(400);
    await quiet(page);
    await drag(page, [150, 400], [220, 330]);
    const { x, y } = await plane(page);
    assert.ok(x > 10 && y > -10, `${x} ${y}`);
    assert.deepEqual(problems, []);
  }));

test('without a lock, the picture is turned and everything follows', () =>
  withGame(PHONE, async ({ page, problems }) => {
    await hand(page, 90);
    await page.tap('#scr');
    await page.tap('#scr');
    assert.equal(await page.$eval('#scr', (e) => e.textContent), 'Screen: landscape');
    await wait(300);
    const seen = await page.evaluate(() => {
      const app = document.querySelector<HTMLElement>('#app')!;
      return {
        ...window.__game.screenState,
        size: [app.offsetWidth, app.offsetHeight],
        portrait: window.__game.game.area.portrait,
      };
    });
    assert.deepEqual(seen, { turn: 90, angle: 90, size: [780, 390], portrait: false });
    await checkTilt(page);
    await page.evaluate(() => (window.__game.pilot.steering = 'touch'));
    const before = await plane(page);
    /* Towards the bottom of the window is towards the right of the turned picture */
    await drag(page, [200, 300], [200, 370]);
    assert.ok((await plane(page)).x > before.x + 8);
    await page.setViewport(PHONE_ON_ITS_SIDE);
    await wait(400);
    assert.equal(await page.evaluate(() => window.__game.screenState.turn), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('leeward.screen')), '"landscape"');
    assert.deepEqual(problems, []);
  }));

test('where the browser can lock the screen, it is asked to', () =>
  withGame(
    PHONE,
    async ({ page, problems }) => {
      await page.tap('#scr');
      await page.tap('#scr');
      await page.tap('#go');
      await wait(900);
      const asked = await page.evaluate(() => (window as any).asked as string[]);
      assert.ok(asked.includes('fullscreen') && asked.includes('landscape'), asked.join());
      assert.equal((await run(page)).mode, 'play');
      assert.deepEqual(problems, []);
    },
    async (page) => {
      await page.evaluateOnNewDocument(() => {
        const asked: string[] = ((window as any).asked = []);
        Object.defineProperty(ScreenOrientation.prototype, 'lock', {
          value: async (to: string) => void asked.push(to),
        });
        Element.prototype.requestFullscreen = async () => void asked.push('fullscreen');
      });
    },
  ));
