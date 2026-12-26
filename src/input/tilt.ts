/* Steering by tilting a phone: lean it to bank, tip it back to climb. */
import { clamp, lerp } from '../math';

const DEGREES = 180 / Math.PI;
/** Time in which the centre follows the hand, after take-off. */
const SETTLE_SECONDS = 0.35;
const PATIENCE_SECONDS = 1.5;
/* In degrees: what is ignored, and what gives full stick */
const DEAD_ZONE = 1.2;
const FULL_LEAN = 22;
const FULL_PITCH = 18;

const wrap = (degrees: number) => ((((degrees + 540) % 360) + 360) % 360) - 180;
const beyondDeadZone = (degrees: number) => Math.sign(degrees) * Math.max(0, Math.abs(degrees) - DEAD_ZONE);

export class Tilt {
  /** Steer with smaller movements. */
  light = false;
  /** Which side of the phone is up, from -1 to 1. */
  side = 0;
  private held: { lean: number; pitch: number } | null = null;
  private centre: { lean: number; pitch: number } | null = null;
  private settleTime = SETTLE_SECONDS;
  private waited = 0;

  /** The centre still follows the hand. */
  get settling() {
    return this.settleTime > 0;
  }

  /** No reading has come for so long that there cannot be a sensor. */
  get missing() {
    return !this.held && this.waited > PATIENCE_SECONDS;
  }

  /** Take the way the phone is held now as straight ahead. */
  recenter() {
    this.centre = null;
    this.settleTime = SETTLE_SECONDS;
  }

  /** A reading of the motion sensor. `angle` is how far the picture is turned on the device, in degrees. */
  feel({ beta, gamma }: { beta: number; gamma: number }, angle: number) {
    /* Gravity as the device feels it, then as the picture does. This keeps working when the phone is upright */
    const b = beta / DEGREES,
      g = gamma / DEGREES,
      a = angle / DEGREES;
    const x = -Math.cos(b) * Math.sin(g),
      y = Math.sin(b),
      z = Math.cos(b) * Math.cos(g);
    this.side = x;
    const across = x * Math.cos(a) - y * Math.sin(a),
      up = x * Math.sin(a) + y * Math.cos(a);
    this.held = { lean: -Math.asin(clamp(across, -1, 1)) * DEGREES, pitch: Math.atan2(up, z) * DEGREES };
  }

  /** Stick positions from -1 to 1, or nothing before the first reading. */
  read(dt: number): { x: number; y: number } | null {
    const { held } = this;
    if (!held) {
      this.waited += dt;
      return null;
    }
    const centre = (this.centre ??= { ...held });
    if (this.settling) {
      this.settleTime -= dt;
      centre.lean = lerp(centre.lean, held.lean, 0.2);
      centre.pitch += wrap(held.pitch - centre.pitch) * 0.2;
    }
    const gain = this.light ? 1.6 : 1;
    const stick = (degrees: number, full: number) =>
      clamp(beyondDeadZone(wrap(degrees) * gain) / full, -1, 1) + 0;
    return { x: stick(held.lean - centre.lean, FULL_LEAN), y: stick(held.pitch - centre.pitch, FULL_PITCH) };
  }
}
