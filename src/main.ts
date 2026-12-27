/* Connects the page to the game: starts it, feeds it input, and draws every frame. */
import './debug';
import { bombSight, dropBomb } from './game/bombs';
import { startBoss } from './game/bosses';
import { addCrate } from './game/crates';
import { roll } from './game/player';
import { damage } from './game/scoring';
import { MISSIONS, missionOf } from './game/missions';
import { createGame, type Game, setPortrait } from './game/state';
import { begin, flyAgain, pause, resume, update } from './game/update';
import { launchWave } from './game/waves';
import { type Action, GamepadReader } from './input/gamepad';
import { Pilot } from './input/pilot';
import { type Direction, inPicture, pictureTurn, type Turn } from './input/screen';
import { Tilt } from './input/tilt';
import { Archipelago } from './land/archipelago';
import { clamp } from './math';
import { element, load, save } from './page';
import { Hud } from './view/hud';
import { createRenderer, Picture } from './view/renderer';
import { growIslands, Scenery } from './view/scenery';
import { engine, setSound, soundOn, startSound, tune } from './view/sound';
import { View } from './view/view';

const coarse = matchMedia('(pointer:coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const installed =
  matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;
const isTouch = () => document.body.classList.contains('touch');
if (coarse) document.body.classList.add('touch');

type TiltSetting = 'tilt' | 'light' | 'drag';
const NEXT_TILT: Record<TiltSetting, TiltSetting> = { tilt: 'light', light: 'drag', drag: 'tilt' };
const TILT_NAMES: Record<TiltSetting, string> = { tilt: 'tilt', light: 'light tilt', drag: 'drag' };
const NEXT_DIRECTION: Record<Direction, Direction> = {
  auto: 'portrait',
  portrait: 'landscape',
  landscape: 'auto',
};

const settings = {
  steer: load<TiltSetting>('steer', 'tilt'),
  direction: load<Direction>('screen', 'auto'),
};

/* ---------- Screen direction ---------- */

/** `angle` is how far the picture is turned on the device in all, by the system and by us. */
const screenState: { turn: Turn; angle: number } = { turn: 0, angle: 0 };
let tilt: Tilt | null = null;
let phoneSide = 0;

function applyScreen() {
  /* Older iPhones only have the second one, which counts from -90 to 180 */
  const angle = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360;
  phoneSide = tilt?.side ?? phoneSide;
  const { turn } = screenState;
  screenState.turn = pictureTurn({
    touch: isTouch(),
    want: settings.direction,
    width: innerWidth,
    height: innerHeight,
    angle,
    side: phoneSide,
    turn,
  });
  document.documentElement.classList.toggle('turnR', screenState.turn === 90);
  document.documentElement.classList.toggle('turnL', screenState.turn === -90);
  const total = (angle + screenState.turn + 360) % 360;
  if (total === screenState.angle) return;
  screenState.angle = total;
  tilt?.recenter();
}

/* TypeScript's own list leaves `lock` out, because Safari does not have it */
type LockableOrientation = ScreenOrientation & { lock?: (direction: string) => Promise<void> };
const orientation = screen.orientation as LockableOrientation | undefined;

async function lockScreen(playing: boolean) {
  try {
    if (settings.direction !== 'auto') await orientation?.lock?.(settings.direction);
    else if (playing) await orientation?.lock?.(orientation.type);
    else orientation?.unlock();
  } catch {
    /* Not possible here. The picture is turned instead */
  }
  applyScreen();
}

for (const type of ['resize', 'orientationchange']) addEventListener(type, applyScreen);
orientation?.addEventListener('change', applyScreen);

/** Browsers lock the screen only in fullscreen. Must run straight from a tap. */
async function fullScreen() {
  if (
    !isTouch() ||
    settings.direction === 'auto' ||
    installed ||
    document.fullscreenElement ||
    !orientation?.lock
  )
    return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    /* The game works in a window too */
  }
}

/* ---------- Start ---------- */

async function boot() {
  setSound(load('sound', true));
  void lockScreen(false);
  const shapes = await growIslands(coarse, (done) => {
    (element('load').firstElementChild as HTMLElement).style.transform = `scaleX(${done})`;
  });
  /* Labels on crates are drawn with this font */
  await document.fonts.load('800 50px "Big Shoulders Display"').catch(() => {});
  const game = createGame({
    random: Math.random,
    islands: new Archipelago(shapes, Math.random),
    best: load('best', 0),
  });
  const host = element('game');
  const scenery = new Scenery(game.islands, shapes, coarse);
  const picture = new Picture(createRenderer(host), scenery, host, coarse);
  const view = new View(game, scenery, picture, coarse, calm);
  play(game, picture, view, host);
}

function play(game: Game, picture: Picture, view: View, host: HTMLElement) {
  const { run, plane, area } = game;
  const pilot = new Pilot(area),
    pad = new GamepadReader(),
    hud = new Hud();
  pilot.inverted = load('flip', false);

  /* ---------- Menu ---------- */

  function showMenu() {
    const { name } = missionOf(run),
      score = Math.floor(run.score).toLocaleString(),
      { mode } = run;
    element('ttl').textContent =
      mode === 'pause' ? 'Paused' : mode === 'over' ? 'Shot down' : 'Leeward Squadron';
    element('go').textContent =
      mode === 'pause' ? 'Resume' : mode === 'over' ? `Fly again from ${name}` : 'Take off';
    element('again').hidden = mode === 'title';
    if (mode === 'over')
      element('msg').textContent = `Score ${score}. Best ${Math.floor(run.best).toLocaleString()}.`;
    if (mode === 'pause') element('msg').textContent = `${name}, score ${score}.`;
    element('inv').textContent = `Pitch: ${pilot.inverted ? 'inverted' : 'normal'}`;
    element('snd').textContent = `Sound: ${soundOn() ? 'on' : 'off'}`;
    element('str').textContent = `Steer: ${TILT_NAMES[settings.steer]}`;
    element('scr').textContent = `Screen: ${settings.direction}`;
    document.body.classList.toggle('play', mode === 'play' || mode === 'dying');
    document.body.classList.toggle('mid', mode === 'pause' || mode === 'over');
  }

  function stop() {
    if (run.mode !== 'play') return;
    pause(game);
    pilot.letGo();
    engine(0, 1);
    void keepAwake(false);
    showMenu();
    element('go').focus();
  }

  let starting = false;
  /** Everything that needs a tap or a key press has to be asked for here: sound, fullscreen and the motion sensor. */
  async function launch(start: () => void) {
    if (starting) return;
    starting = true;
    startSound();
    (document.activeElement as HTMLElement | null)?.blur();
    const full = fullScreen();
    try {
      await startTilt();
      await full;
      await lockScreen(run.mode === 'play');
    } finally {
      starting = false;
    }
    start();
    if (tilt) pilot.steering = 'tilt';
    else if (coarse) pilot.steering = 'touch';
    Object.assign(pilot.target, { x: plane.x, y: plane.y });
    showMenu();
    void keepAwake(true);
  }

  const go = () =>
    launch(() => {
      if (run.mode === 'pause') resume(game);
      else if (run.mode === 'over') flyAgain(game);
      else begin(game, 0);
    });

  let awake: WakeLockSentinel | undefined;
  async function keepAwake(on: boolean) {
    try {
      if (on && (!awake || awake.released)) awake = await navigator.wakeLock?.request('screen');
      if (!on || run.mode !== 'play') {
        await awake?.release();
        awake = undefined;
      }
    } catch {
      /* The screen may dim, and that is all */
    }
    if (coarse) await lockScreen(run.mode === 'play');
  }

  /* ---------- Tilt ---------- */

  const feel = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta !== null && gamma !== null) tilt?.feel({ beta, gamma }, screenState.angle);
  };

  async function startTilt() {
    tilt = null;
    if (!isTouch() || settings.steer === 'drag' || !('DeviceOrientationEvent' in window)) return;
    /* iPhones ask the player first */
    const sensor = DeviceOrientationEvent as { requestPermission?: () => Promise<string> };
    try {
      if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted') {
        hud.notice('Drag to steer', 'Motion access was refused');
        return;
      }
    } catch {
      return;
    }
    /* Adding the same listener again changes nothing */
    addEventListener('deviceorientation', feel);
    tilt = new Tilt();
    tilt.light = settings.steer === 'light';
  }

  function followTilt(dt: number) {
    if (!tilt || run.mode !== 'play') return;
    if (tilt.missing) {
      tilt = null;
      pilot.steering = 'touch';
      hud.notice('Drag to steer', 'No motion sensor available here');
      return;
    }
    /* Which way is up may only become clear once the sensor answers */
    if (screenState.turn && tilt.settling) applyScreen();
    const stick = tilt.read(dt);
    if (stick && pilot.steering === 'tilt') pilot.tilt(stick, dt);
  }

  /* ---------- Keys, mouse, touch and gamepad ---------- */

  const act: Record<Action, () => void> = {
    roll: () => roll(game),
    bomb: () => dropBomb(game),
    pause: () => (run.mode === 'play' ? stop() : run.mode !== 'dying' && void go()),
  };
  const KEYS: Record<string, Action> = {
    KeyE: 'roll',
    KeyQ: 'roll',
    KeyF: 'bomb',
    KeyB: 'bomb',
    ShiftLeft: 'bomb',
    ShiftRight: 'bomb',
    KeyP: 'pause',
    Escape: 'pause',
  };

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (run.mode === 'play') {
      if (/^Arrow|^Space$/.test(e.code)) e.preventDefault();
      pilot.press(e.code);
      if (e.repeat) return;
      if (e.code in KEYS) act[KEYS[e.code]]();
      if (e.code === 'KeyM') element('snd').click();
      return;
    }
    const onButton = (e.target as HTMLElement).tagName === 'BUTTON';
    const starts = e.code === 'KeyP' || ((e.code === 'Enter' || e.code === 'Space') && !onButton);
    if (e.repeat || !starts || run.mode === 'dying') return;
    e.preventDefault();
    void go();
  });
  addEventListener('keyup', (e) => pilot.release(e.code));

  const place = (e: PointerEvent) =>
    inPicture(screenState.turn, { x: e.clientX, y: e.clientY }, { width: innerWidth, height: innerHeight });
  function pointMouse(e: PointerEvent) {
    const { x, y, width, height } = place(e);
    pilot.pointAt(x / width, y / height);
  }
  let finger: { id: number; x: number; y: number } | null = null;

  host.addEventListener('contextmenu', (e) => e.preventDefault());
  host.addEventListener('pointerdown', (e) => {
    if (run.mode !== 'play') return;
    e.preventDefault();
    host.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      if (e.button === 2) return act.bomb();
      pilot.trigger = true;
      pointMouse(e);
    } else if (pilot.steering !== 'tilt') {
      document.body.classList.add('touch');
      pilot.grab(plane);
      finger = { id: e.pointerId, ...place(e) };
    }
  });
  host.addEventListener('pointermove', (e) => {
    if (run.mode !== 'play') return;
    if (e.pointerType === 'mouse') {
      if (e.movementX || e.movementY) pointMouse(e);
    } else if (finger?.id === e.pointerId) {
      const { x, y } = place(e);
      pilot.drag(x - finger.x, y - finger.y, Math.min(innerWidth, innerHeight));
      Object.assign(finger, { x, y });
    }
  });
  for (const type of ['pointerup', 'pointercancel'] as const)
    host.addEventListener(type, (e) => {
      if (e.pointerType === 'mouse' ? e.button !== 2 : finger?.id === e.pointerId) {
        pilot.trigger = false;
        finger = null;
      }
    });
  for (const button of document.querySelectorAll<HTMLElement>('#touch button'))
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      act[button.dataset.a === 'loop' ? 'roll' : 'bomb']();
    });

  addEventListener('blur', stop);
  document.addEventListener('visibilitychange', () => document.hidden && stop());
  document.addEventListener('fullscreenchange', () => void lockScreen(run.mode === 'play'));

  const onClick = (id: string, action: () => void) => element(id).addEventListener('click', action);
  onClick('go', () => void go());
  onClick('again', () => void launch(() => begin(game, 0)));
  onClick('menuBtn', stop);
  onClick('inv', () => {
    pilot.inverted = !pilot.inverted;
    save('flip', pilot.inverted);
    showMenu();
  });
  onClick('snd', () => {
    setSound(!soundOn());
    save('sound', soundOn());
    showMenu();
  });
  onClick('str', () => {
    settings.steer = NEXT_TILT[settings.steer] ?? 'tilt';
    save('steer', settings.steer);
    showMenu();
  });
  onClick('scr', () => {
    settings.direction = NEXT_DIRECTION[settings.direction] ?? 'auto';
    save('screen', settings.direction);
    void lockScreen(false);
    showMenu();
  });

  function readPad() {
    const connected = navigator.getGamepads().find((one) => one !== null);
    if (!connected) return undefined;
    const { actions, ...stick } = pad.read(connected);
    for (const action of actions) act[action]();
    return stick;
  }

  /* ---------- Every frame ---------- */

  function step(dt: number) {
    const stick = readPad();
    if (run.mode === 'pause') return;
    followTilt(dt);
    update(game, dt, pilot.command(plane, stick));
    view.update(dt);
    for (const event of game.events) {
      if (event.type === 'notice') hud.notice(event.title, event.detail, event.seconds);
      if (event.type === 'ended') {
        save('best', run.best);
        void keepAwake(false);
        showMenu();
        element('go').focus();
      }
    }
    game.events.length = 0;
  }

  function hum() {
    tune.mode = run.mode === 'pause' ? 'silent' : run.mode === 'play' ? 'play' : 'title';
    tune.key = missionOf(run).key;
    tune.boss = run.boss !== null;
    const effort = 1 + Math.hypot(plane.vx, plane.vy) * 0.0035 + (run.roll > 0 ? 0.25 : 0);
    if (run.mode !== 'pause') engine(run.mode === 'play' ? 0.13 : 0, effort);
  }

  const resize = () => setPortrait(game, picture.resize());

  /** Lower the resolution a notch when the machine cannot hold a smooth rate. */
  let average = 0.016,
    frames = 0;
  function keepSmooth(seconds: number) {
    if (seconds >= 0.25 || ++frames <= 60) return;
    average = average * 0.97 + seconds * 0.03;
    if (average <= 0.0235 || picture.ratio <= 0.6 || frames <= (coarse ? 80 : 150)) return;
    picture.ratio = Math.max(0.6, picture.ratio - 0.25);
    frames = 0;
    average = 0.016;
    resize();
  }

  let previous = performance.now();
  function frame(now: number) {
    requestAnimationFrame(frame);
    const seconds = (now - previous) / 1000,
      dt = clamp(seconds, 0.0001, 0.05);
    previous = now;
    step(dt);
    view.render(dt);
    hud.update(game, dt);
    hum();
    keepSmooth(seconds);
  }

  new ResizeObserver(resize).observe(host);
  resize();
  /* Fly on for a while, so that there are islands behind the title */
  game.islands.next = -950;
  for (let i = 0; i < 330; i++) game.islands.update(0.05, 80, MISSIONS[0]);
  view.update(0.016);
  view.render(0.016);
  showMenu();
  element('load').hidden = true;
  element<HTMLButtonElement>('go').disabled = false;
  /* For the console and for the browser checks */
  window.__game = {
    game,
    pilot,
    picture,
    screenState,
    settings,
    step,
    rules: { begin, startBoss, launchWave, addCrate, damage, roll, dropBomb, bombSight },
  };
  window.__ok = true;
  requestAnimationFrame(frame);
}

boot().catch((error: unknown) => {
  console.error(error);
  element('fail').style.display = 'block';
  element('load').hidden = true;
});

/* ---------- Install and offline ---------- */

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}
let installPrompt: InstallPrompt | null = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e as InstallPrompt;
  element('inst').hidden = false;
});
addEventListener('appinstalled', () => {
  element('inst').hidden = true;
  element('note').textContent = 'Installed. It now plays without a connection.';
});
element('inst').addEventListener('click', () => {
  element('inst').hidden = true;
  void installPrompt?.prompt();
  installPrompt = null;
});

/* While developing, a kept copy would hide changes */
if (import.meta.env.PROD && 'serviceWorker' in navigator && self === top)
  navigator.serviceWorker
    .register('sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      const { userAgent, platform, maxTouchPoints } = navigator;
      const apple = /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
      const how = apple ? ' To install it, tap Share, then Add to Home Screen.' : '';
      if (!installed) element('note').textContent = `Ready for offline play.${how}`;
    })
    .catch(() => {});
