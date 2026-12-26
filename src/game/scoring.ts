/* What hits do to enemies. */
import type { Enemy } from './things';

export function damage(enemy: Enemy, amount: number) {
  enemy.hp -= amount;
  enemy.flash = 1;
}
