/* Turns whatever the player steers with into stick positions. */
import type { Area, Command, Plane } from '../game/state';

export class Pilot {
  private readonly keys = new Set<string>();

  constructor(_area: Area) {}

  press(key: string) {
    this.keys.add(key);
  }

  release(key: string) {
    this.keys.delete(key);
  }

  command(_plane: Plane): Command {
    const held = (...keys: string[]) => (keys.some((key) => this.keys.has(key)) ? 1 : 0);
    const x = held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA');
    const y = held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS');
    const share = x && y ? 0.8 : 1;
    return { x: x * share, y: y * share, fire: false };
  }
}
