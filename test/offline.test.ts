import { expect, test } from 'vitest';
import { filesToKeep, staleCaches, versionOf } from '../src/offline';

test('every published file is kept, and the page under the address people open', () => {
  expect(filesToKeep(['index.html', 'assets/main-abc.js', 'icons/icon-192.png'])).toEqual([
    './',
    'assets/main-abc.js',
    'icons/icon-192.png',
  ]);
});

test('the offline script itself and licence texts are left out', () => {
  expect(filesToKeep(['sw.js', '.nojekyll', 'fonts/LICENSE-barlow.txt', 'index.html'])).toEqual(['./']);
});

test('changing any file gives a new version, and unchanged files keep the version', () => {
  const before = versionOf({ 'index.html': 'page', 'main.js': 'code' });
  expect(versionOf({ 'main.js': 'code', 'index.html': 'page' })).toBe(before);
  expect(versionOf({ 'index.html': 'page', 'main.js': 'other code' })).not.toBe(before);
  expect(versionOf({ 'index.html': 'page', 'renamed.js': 'code' })).not.toBe(before);
});

test('old copies of this game are deleted, and copies of other games are left alone', () => {
  expect(staleCaches(['leeward-3', 'leeward-abc', 'emberline-2'], 'leeward-abc')).toEqual(['leeward-3']);
});
