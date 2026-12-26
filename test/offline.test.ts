import { expect, test } from 'vitest';
import { filesToKeep } from '../src/offline';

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
