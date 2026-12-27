/* Wide, round hills that roll on through the whole flight, on both sides of a flat valley for the road. */
import { smooth } from '../math';

/** Half the width of the flat valley. */
export const VALLEY = 32;

/**
 * Height above the plain, or -1 in the valley. `top` is about the height of the tallest hill, and `y` is measured
 * along the whole flight. `hills` in the shaders has the same sum, so change both together.
 */
export function hillHeight(top: number, x: number, y: number): number {
  const { sin, abs } = Math;
  if (abs(x) <= VALLEY) return -1;
  const u = x + 34 * sin(y * 0.0071 + 1),
    v = y + 46 * sin(x * 0.0083);
  const round = (0.5 + 0.5 * sin(u * 0.021 + 0.6)) * (0.5 + 0.5 * sin(v * 0.0235));
  const broad = 0.5 + 0.5 * sin(u * 0.0095 + 2) * sin(v * 0.0088 + 1);
  return (
    top * smooth(VALLEY, 125, abs(x)) * (round * (0.55 + 0.3 * sin(y * 0.0043 + x * 0.006)) + broad * 0.3)
  );
}
