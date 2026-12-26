/* Screen direction. Browsers that cannot lock the screen, such as those on iPhones, get a picture that is turned instead. */
export type Direction = 'auto' | 'portrait' | 'landscape';
/** Degrees by which the picture is turned inside the window. */
export type Turn = 0 | 90 | -90;

export interface ScreenState {
  touch: boolean;
  want: Direction;
  width: number;
  height: number;
  /** How far the system has already turned the picture: 0, 90, 180 or 270 degrees. */
  angle: number;
  /** Which side of the phone is up, from -1 to 1, as felt by the motion sensor. */
  side: number;
  /** The current turn. */
  turn: Turn;
}

export function pictureTurn({ touch, want, width, height, angle, side, turn }: ScreenState): Turn {
  const fits = want === 'auto' || width > height === (want === 'landscape');
  if (!touch || fits) return 0;
  if (angle === 90) return -90;
  if (angle === 270) return 90;
  if (Math.abs(side) > 0.35) return side > 0 === (angle === 0) ? 90 : -90;
  return turn || 90;
}

/** Where a point of the window is inside the picture, and the size of the picture. */
export function inPicture(
  turn: Turn,
  { x, y }: { x: number; y: number },
  { width, height }: { width: number; height: number },
) {
  if (turn === 90) return { x: y, y: width - x, width: height, height: width };
  if (turn === -90) return { x: height - y, y: x, width: height, height: width };
  return { x, y, width, height };
}
