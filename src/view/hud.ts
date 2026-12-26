/* The readouts over the picture. */
import { BOSS_NAMES } from '../game/bosses';
import { SECTOR_LENGTH } from '../game/director';
import { multiplier } from '../game/scoring';
import { type BossType, SECTORS } from '../game/sectors';
import type { Game } from '../game/state';
import { clamp } from '../math';
import { element } from '../page';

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
      { boss } = run;
    this.put('score', Math.floor(run.score), (v) => (element('score').textContent = v.toLocaleString()));
    this.put('chain', multiplier(game), (v) => (element('chain').textContent = v > 1 ? `×${v}` : ''));
    this.put('sector', SECTORS[run.stage].name, (v) => (element('sname').textContent = v));
    this.put('progress', clamp(run.distance / SECTOR_LENGTH, 0, 1).toFixed(3), (v) => fill('prog', v));
    this.put('armor', run.armor, (v) => {
      light('pips', v);
      element('pips').classList.toggle('hurt', v < 3);
    });
    this.put('bombs', run.bombs, (v) => light('bombs', v));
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

const fill = (id: string, share: string) => (element(id).style.transform = `scaleX(${share})`);
const light = (id: string, count: number) =>
  Array.from(element(id).children).forEach((pip, i) => (pip.className = i < count ? 'on' : ''));
