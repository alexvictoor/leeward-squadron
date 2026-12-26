/* Turns whatever the player steers with into stick positions. */
import { type Area, CENTRE, type Command, IDLE, type Plane } from '../game/state';
import { clamp, damp, lerp } from '../math';

export type Steering = 'keys' | 'mouse' | 'touch' | 'tilt' | 'pad';
/** How far the aircraft goes for a drag across the shorter side of the screen. */
const DRAG_REACH = 88;
const STEERING_KEY = /^Arrow|^Key[WASD]$/;

export class Pilot {
  /** Up means down, as with a real stick. */
  inverted = false;
  /** The mouse button is down. */
  trigger = false;
  /** What the player used last. */
  steering: Steering = 'keys';
  /** Where the aircraft should go, when it is not steered by keys. */
  readonly target = { x: 0, y: 0 };
  private readonly keys = new Set<string>();

  private get up() {
    return this.inverted ? -1 : 1;
  }

  constructor(private readonly area: Area) {}

  press(key: string) {
    this.keys.add(key);
    if (STEERING_KEY.test(key)) this.steering = 'keys';
  }

  release(key: string) {
    this.keys.delete(key);
  }

  /** Forget everything that is held down. */
  letGo() {
    this.keys.clear();
    this.trigger = false;
  }

  /** Aim at a place in the picture, from 0 to 1 across and down. */
  pointAt(across: number, down: number) {
    const { X, LOW, HIGH } = this.area;
    this.steering = 'mouse';
    this.target.x = clamp((across * 2 - 1) * 1.3, -1, 1) * X;
    this.target.y = lerp(LOW, HIGH, clamp((1 - down * 2) * this.up * 0.66 + 0.5, 0, 1));
  }

  /** Hold the aircraft where it is, ready to be dragged. */
  grab({ x, y }: Plane) {
    this.steering = 'touch';
    Object.assign(this.target, { x, y });
  }

  /** Move by a distance in pixels, on a screen whose shorter side is `side` pixels. */
  drag(right: number, down: number, side: number) {
    const { X, LOW, HIGH } = this.area,
      scale = DRAG_REACH / side;
    this.target.x = clamp(this.target.x + right * scale, -X, X);
    this.target.y = clamp(this.target.y - down * this.up * scale, LOW, HIGH);
  }

  /** Follow the tilt of a phone, given as stick positions from -1 to 1. */
  tilt(stick: { x: number; y: number }, dt: number) {
    const { X, LOW, HIGH } = this.area,
      y = stick.y * this.up;
    this.target.x = damp(this.target.x, stick.x * X, 16, dt);
    this.target.y = damp(this.target.y, lerp(CENTRE, y > 0 ? HIGH : LOW, Math.abs(y)), 16, dt);
  }

  command(plane: Plane, pad: Command = IDLE): Command {
    if (pad.x || pad.y) this.steering = 'pad';
    const { x, y } = this.stick(plane, pad);
    const automatic = this.steering === 'touch' || this.steering === 'tilt';
    return { x, y, fire: automatic || pad.fire || this.trigger || this.keys.has('Space') };
  }

  private stick(plane: Plane, pad: Command) {
    if (this.steering === 'pad') return { x: pad.x, y: pad.y * this.up };
    return this.steering === 'keys' ? this.fromKeys() : this.towardsTarget(plane);
  }

  private fromKeys() {
    const held = (...keys: string[]) => (keys.some((key) => this.keys.has(key)) ? 1 : 0);
    const x = held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA');
    const y = (held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS')) * this.up;
    const share = x && y ? 0.8 : 1;
    return { x: x * share, y: y * share };
  }

  private towardsTarget({ x, y }: Plane) {
    return { x: clamp((this.target.x - x) * 0.15, -1, 1), y: clamp((this.target.y - y) * 0.15, -1, 1) };
  }
}
