import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { filesToKeep, versionOf } from './src/offline.ts';

/* Once everything is written, tell the service worker which files exist and which version they make up. */
function offlineCopy(): Plugin {
  return {
    name: 'offline-copy',
    apply: 'build',
    writeBundle({ dir }) {
      const root = dir!;
      const published = readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) =>
          join(entry.parentPath, entry.name)
            .slice(root.length + 1)
            .replaceAll('\\', '/'),
        )
        .sort();
      const contents = Object.fromEntries(
        published.map((file) => [file, readFileSync(join(root, file), 'latin1')]),
      );
      const script = join(root, 'sw.js');
      writeFileSync(
        script,
        readFileSync(script, 'utf8')
          .replace('__OFFLINE_FILES__', JSON.stringify(filesToKeep(published)))
          .replace('__OFFLINE_VERSION__', versionOf(contents)),
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offlineCopy()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/sw.ts' },
      output: { entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
  test: { include: ['test/**/*.test.ts'] },
});
