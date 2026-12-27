import { expect, test } from 'vitest';
import { MISSIONS } from '../src/game/missions';
import { Archipelago } from '../src/land/archipelago';
import { hillHeight } from '../src/land/hills';
import { createIsland } from '../src/land/island';
import { seeded } from '../src/math';

const STEP = 10;
const height = (x: number, y: number) => hillHeight(36, x, y);

test('hills are wide, round and close together, on both sides of a flat valley', () => {
  let steepest = 0;
  for (let y = 0; y > -6000; y -= STEP) {
    for (let x = -32; x <= 32; x += 8) expect(height(x, y)).toBe(-1);
    for (let x = 40; x < 400; x += STEP)
      for (const side of [-1, 1])
        steepest = Math.max(steepest, Math.abs(height(side * (x + STEP), y) - height(side * x, y)) / STEP);
  }
  expect(steepest).toBeLessThan(0.7);
  /* Tops: higher than everything around them, at some distance */
  for (const side of [-1, 1]) {
    let tops = 0;
    for (let y = 0; y > -6000; y -= STEP)
      for (let x = 60; x < 400; x += STEP) {
        const top = height(side * x, y);
        if (top < 14) continue;
        const around = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);
        const higher = (reach: number) =>
          around.every((a) => top > height(side * x + Math.cos(a) * reach, y + Math.sin(a) * reach));
        if (higher(STEP * 1.5) && higher(60)) tops++;
      }
    /* At least one for every 300 units on each side */
    expect(tops).toBeGreaterThanOrEqual(20);
  }
});

test('the hills come towards the player at the speed of the flight', () => {
  const land = new Archipelago([createIsland('volcano', 1.3, 32, 0)], seeded(3)),
    mission = { kinds: [], gap: [0, 0], hills: 36 } as const;
  land.arrange(mission);
  const ahead = land.groundAt(150, -300);
  expect(ahead).toBeGreaterThan(0);
  for (let i = 0; i < 10; i++) land.update(0.1, 80, mission);
  expect(land.groundAt(150, -220)).toBeCloseTo(ahead, 6);
  expect(MISSIONS.filter(({ land }) => land === 'fields').every(({ hills }) => hills)).toBe(true);
});
