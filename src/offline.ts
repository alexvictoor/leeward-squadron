/* What the service worker keeps for offline play. */

const NOT_NEEDED = /^sw\.js$|^\.|\.txt$/;

export function filesToKeep(published: string[]): string[] {
  return published.filter((file) => !NOT_NEEDED.test(file)).map((file) => (file === 'index.html' ? './' : file));
}
