/* A shore that runs along the whole flight: sea, a beach, and behind it cliffs or dunes with farmland on top. */
import { clamp, smooth } from '../math';

export interface Coast {
  /** How far to the side the waterline is, on average. Negative puts the land on the left. */
  shore: number;
  /** Height of the cliffs, from 0 for a low coast to 1. */
  cliffs: number;
}

/**
 * Height above the waterline, negative under water. `x` is to the side, and `y` is measured along the whole flight.
 * `coast` in the shaders has the same sum, so change both together.
 */
export function coastHeight({ shore, cliffs }: Coast, x: number, y: number): number {
  const { sin, max, abs } = Math;
  const inland = x * Math.sign(shore) - abs(shore) - 14 * sin(y * 0.0043) - 8 * sin(y * 0.0117 + 1);
  if (inland < 0) return max(inland * 0.05 - max(-inland - 25, 0) * 0.16, -40);
  const beach = 27 + 8 * sin(y * 0.0061 + 2);
  const sand = Math.min(inland / beach, 1) * 2.4;
  /* Buttresses and gullies */
  const bend = y + 19 * sin(y * 0.037) + 7 * sin(y * 0.091 + 1);
  const rough = 3.2 * sin(bend * 0.061) + 1.5 * sin(bend * 0.149 + 2) * (1 + sin(y * 0.023));
  const back = inland - beach + rough + 0.7 * sin(bend * 0.47) * sin(y * 0.083);
  const top = 5 + cliffs * clamp(27 + 20 * sin(y * 0.0037 + 0.7) + 8 * sin(y * 0.0102), 0, 50);
  const rolling = (3 + 3 * sin(y * 0.013) * sin(inland * 0.021) + inland * 0.012) * smooth(20, 90, back);
  return sand + smooth(0, 9 + 12 * (1 - cliffs), back) * top + rolling;
}
