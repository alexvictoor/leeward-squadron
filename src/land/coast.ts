/* A shore that runs along the whole flight: sea, a beach, and behind it cliffs or dunes with farmland on top. */
import { clamp, smooth } from '../math';

export interface Coast {
  /** How far to the side the waterline is, on average. Negative puts the land on the left. */
  shore: number;
  /** Height of the cliffs, from 0 for a low coast to 1. */
  cliffs: number;
}

/** How far to the side the waterline is. */
export const waterline = (shore: number, y: number) =>
  Math.abs(shore) + 14 * Math.sin(y * 0.0043) + 8 * Math.sin(y * 0.0117 + 1);

/** Distance from the waterline to the foot of the cliffs: round buttresses with sharp gullies between them. */
export function cliffFoot(y: number) {
  const { sin, abs } = Math;
  /* Spacing and depth both change along the way, or it would look like a row of pillars */
  const bend = y + 19 * sin(y * 0.037) + 26 * sin(y * 0.0163 + 1);
  const rough =
    (7 + 5 * sin(y * 0.0113 + 2)) * abs(sin(bend * 0.033)) +
    1.6 * abs(sin(bend * 0.083 + 1.3)) * (1 + sin(y * 0.023));
  return 40 + 8 * sin(y * 0.0061 + 2) + 4 * sin(y * 0.0167) - rough;
}

/**
 * Height above the waterline, negative under water. `x` is to the side, and `y` is measured along the whole flight.
 * `coastAt` in the shaders has the same sum, so change both together.
 */
export function coastHeight({ shore, cliffs }: Coast, x: number, y: number): number {
  const { sin, max, abs, min } = Math;
  const inland = x * Math.sign(shore) - waterline(shore, y);
  if (inland < 0) return max(inland * 0.05 - max(-inland - 25, 0) * 0.16, -40);
  const foot = cliffFoot(y),
    back = inland - foot,
    sand = min(inland / foot, 1) * 2.4;
  /* Dry valleys cut through the edge, and climb as they go inland */
  const valley = 1 - smooth(0.04, 0.42, abs(sin(y * 0.0052 + 0.6 + 0.3 * sin(y * 0.0031))));
  const top =
    5 +
    cliffs *
      clamp(33 + 11 * sin(y * 0.0037 + 0.7) + 7 * sin(y * 0.0112), 0, 50) *
      (1 - 0.88 * valley * (1 - smooth(15, 80, back)));
  /* Some stretches have slipped, and lean back */
  const slip = smooth(0.1, 0.9, sin(y * 0.0137 + 2 * sin(y * 0.0041)));
  const width = 8 + 13 * (1 - cliffs) + cliffs * (20 * slip + 9 * valley);
  /* Blocks that stand out at one height and not at another */
  const along = y + 11 * sin(y * 0.053 + 1) + 4 * sin(y * 0.171 + inland * 0.25);
  const blocks =
    (1.2 + sin(y * 0.0271)) * sin(along * 0.117 + inland * 0.5) +
    (0.8 + 0.7 * sin(y * 0.0391 + 2)) * sin(along * 0.271 - inland * 0.8);
  const rise = clamp((back + cliffs * blocks) / width, 0, 1);
  /* Ledges, in some places more than in others */
  const ledges =
    (0.5 + 0.5 * sin(y * 0.0093)) * sin(rise * 18.85 + 1.5 * sin(y * 0.017)) * 0.2 * rise * (1 - rise);
  const step = clamp(rise + ledges, 0, 1);
  /* Heaps of fallen chalk at the foot */
  const heap = cliffs * 6 * max(sin(y * 0.041 + 1.3 * sin(y * 0.017)), 0) * smooth(-8, 1, back) * (1 - step);
  const rolling = (3 + 3 * sin(y * 0.013) * sin(inland * 0.021) + inland * 0.012) * smooth(20, 90, back);
  return sand + step * (1.5 - 0.5 * step * step) * top + heap + rolling;
}
