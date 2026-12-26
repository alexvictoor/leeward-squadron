import { expect, test } from 'vitest';
import { filesToKeep } from '../src/offline';

test('every published file is kept, and the page under the address people open', () => {
  expect(filesToKeep(['index.html', 'assets/main-abc.js', 'icons/icon-192.png'])).toEqual([
    './',
    'assets/main-abc.js',
    'icons/icon-192.png',
  ]);
});
