/* Flight paths of enemy aircraft: a place for every moment, or nothing once the path is finished. */
export type Path = (t: number) => readonly [x: number, y: number, z: number] | null;
