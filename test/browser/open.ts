/* Opens the built game in the Chrome that is installed on this computer. Run `npm run build` first. */
import { existsSync } from 'node:fs';
import { type AddressInfo } from 'node:net';
import puppeteer, { type Browser, type Page, type Viewport } from 'puppeteer-core';
import { preview } from 'vite';

export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
export const DESKTOP: Viewport = { width: 1280, height: 740 };
export const PHONE: Viewport = {
  width: 390,
  height: 780,
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
};
export const PHONE_ON_ITS_SIDE: Viewport = { ...PHONE, width: 780, height: 390, isLandscape: true };

export interface Session {
  page: Page;
  /** Whatever went wrong on the page. Should stay empty. */
  problems: string[];
  stopServer: () => Promise<void>;
}

export async function withGame(
  viewport: Viewport,
  check: (session: Session) => Promise<void>,
  prepare?: (page: Page) => Promise<void>,
) {
  if (!existsSync('dist/index.html')) throw new Error('Run `npm run build` first');
  const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
  const { port } = server.httpServer.address() as AddressInfo;
  let browser: Browser | undefined;
  const stopServer = async () => {
    if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
    await server.close();
  };
  try {
    const args = ['--enable-gpu', '--autoplay-policy=no-user-gesture-required'];
    if (process.platform === 'darwin') args.push('--use-angle=metal');
    browser = await puppeteer.launch({ channel: 'chrome', headless: true, args, defaultViewport: viewport });
    const page = await browser.newPage(),
      problems: string[] = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => ['error', 'warn'].includes(m.type()) && problems.push(m.text()));
    await prepare?.(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction('window.__ok', { timeout: 40000 });
    await check({ page, problems, stopServer });
  } finally {
    await browser?.close();
    await stopServer().catch(() => {});
  }
}

/** Empty the sky and hold back waves and islands. */
export const quiet = (page: Page) =>
  page.evaluate(() => {
    const { game } = window.__game;
    game.things.length = game.rounds.length = 0;
    Object.assign(game.run, { wave: Infinity, safe: 0 });
    game.islands.clear();
    game.islands.next = Infinity;
  });
export const run = (page: Page) => page.evaluate(() => ({ ...window.__game.game.run, boss: null }));
export const plane = (page: Page) => page.evaluate(() => ({ ...window.__game.game.plane }));
