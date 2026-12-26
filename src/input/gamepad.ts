/* Reads a gamepad with the standard layout. */
export type Action = 'roll' | 'bomb' | 'pause';
const ACTIONS: readonly [button: number, Action][] = [
  [1, 'roll'],
  [2, 'bomb'],
  [9, 'pause'],
];
const FIRE_BUTTONS = [0, 7];
const DEAD_ZONE = 0.16;

interface PadState {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

export class GamepadReader {
  private held = new Set<Action>();

  read({ axes, buttons }: PadState) {
    const stick = (value = 0) => (Math.abs(value) < DEAD_ZONE ? 0 : value);
    const down = (button: number) => buttons[button]?.pressed ?? false;
    const now = ACTIONS.filter(([button]) => down(button)).map(([, action]) => action);
    const actions = now.filter((action) => !this.held.has(action));
    this.held = new Set(now);
    return { x: stick(axes[0]), y: 0 - stick(axes[1]), fire: FIRE_BUTTONS.some(down), actions };
  }
}
