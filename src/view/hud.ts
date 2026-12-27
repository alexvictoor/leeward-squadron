/* The readouts over the picture. */
import { BOSS_NAMES } from '../game/bosses';
import { fitting } from '../game/career';
import { progress } from '../game/goals';
import { safePoints } from '../game/safe';
import { multiplier } from '../game/scoring';
import { type BossType, missionOf } from '../game/missions';
import type { Game } from '../game/state';
import { element } from '../page';
import { dollars } from './menu';

export class Hud {
  private readonly shown = new Map<string, string | number>();
  private noticeTime = 0;

  notice(title: string, detail = '', seconds = 2.4) {
    const box = element('toast');
    box.textContent = title;
    if (detail) {
      const small = document.createElement('small');
      small.textContent = detail;
      box.append(small);
    }
    box.style.opacity = '1';
    this.noticeTime = seconds;
  }

  update(game: Game, dt: number) {
    const { run } = game,
      { boss } = run,
      { armor, bombs } = fitting(game.career);
    this.put('score', Math.floor(run.score), (v) => (element('score').textContent = v.toLocaleString()));
    this.put('chain', multiplier(game), (v) => (element('chain').textContent = v > 1 ? `×${v}` : ''));
    this.put('mission', missionOf(run).name, (v) => {
      element('sname').textContent = v;
      safePoints(run).forEach((share, i) => (element(`safe${i + 1}`).style.left = `${share * 100}%`));
    });
    this.put('task', left(run), (v) => (element('task').textContent = v));
    this.put('money', run.cash, (v) => (element('cash').textContent = v ? dollars(v) : ''));
    this.put('point', run.point, (v) => {
      for (const i of [1, 2]) element(`safe${i}`).className = v >= i ? 'on' : '';
    });
    this.put('progress', progress(run).toFixed(3), (v) => fill('prog', v));
    this.put('armor size', armor, (v) => resize('pips', v));
    this.put('rack size', Math.max(bombs, run.bombs), (v) => resize('bombs', v));
    this.put('armor', `${run.armor}/${armor}`, () => {
      const v = run.armor;
      light('pips', v);
      element('pips').classList.toggle('hurt', v < 3);
    });
    this.put('bombs', `${run.bombs}/${bombs}`, () => light('bombs', run.bombs));
    this.put('roll', (run.stunt / 100).toFixed(2), (v) => fill('lbar', v));
    this.put('boss name', boss?.type ?? '', (v) => {
      element('boss').style.display = v ? 'block' : 'none';
      if (v) element('bname').textContent = BOSS_NAMES[v as BossType];
    });
    if (boss) this.put('boss', Math.max(boss.hp / boss.boss!.full, 0).toFixed(2), (v) => fill('bhp', v));
    if (this.noticeTime > 0 && (this.noticeTime -= dt) <= 0) element('toast').style.opacity = '0';
  }

  /** Touch the page only when a value has changed. */
  private put<T extends string | number>(name: string, value: T, show: (value: T) => void) {
    if (this.shown.get(name) === value) return;
    this.shown.set(name, value);
    show(value);
  }
}

/** What is left to do, for next to the name of the mission. */
function left(run: Game['run']): string {
  const { goal, sea } = missionOf(run);
  switch (goal.type) {
    case 'down':
      return `${run.done} of ${goal.count} aircraft`;
    case 'strike':
      return `${run.done} of ${goal.count} ${sea ? 'ships' : 'vehicles'}`;
    case 'reach':
      return `${Math.max(0, (goal.distance - run.distance) / 1000).toFixed(1)} km to go`;
    case 'boss':
      return run.boss ? '' : BOSS_NAMES[goal.boss];
  }
}

/** Give a row of pips as many places as it needs. */
const resize = (id: string, count: number) =>
  element(id).replaceChildren(...Array.from({ length: count }, () => document.createElement('i')));
const fill = (id: string, share: string) => (element(id).style.transform = `scaleX(${share})`);
const light = (id: string, count: number) =>
  Array.from(element(id).children).forEach((pip, i) => (pip.className = i < count ? 'on' : ''));
