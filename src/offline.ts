/* What the service worker keeps for offline play. */

const NOT_NEEDED = /^sw\.js$|^\.|\.txt$/;

export function filesToKeep(published: string[]): string[] {
  return published
    .filter((file) => !NOT_NEEDED.test(file))
    .map((file) => (file === 'index.html' ? './' : file));
}

/** A short name for this exact set of files, so that installed copies notice when anything changed. */
export function versionOf(contents: Record<string, string>): string {
  let hash = 2166136261;
  for (const name of Object.keys(contents).sort())
    for (const char of `${name}\0${contents[name]}\0`)
      hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return (hash >>> 0).toString(16);
}

/** Other games share the same web address, so only caches with this prefix are ours to delete. */
export const CACHE_PREFIX = 'leeward-';

export const staleCaches = (all: string[], current: string): string[] =>
  all.filter((name) => name.startsWith(CACHE_PREFIX) && name !== current);
