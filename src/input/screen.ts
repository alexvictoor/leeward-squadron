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

export function pictureTurn({ touch, want, width, height }: ScreenState): Turn {
  const fits = want === 'auto' || width > height === (want === 'landscape');
  return !touch || fits ? 0 : 90;
}
