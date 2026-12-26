/* What the service worker keeps for offline play. */

export function filesToKeep(published: string[]): string[] {
  return published.map((file) => (file === 'index.html' ? './' : file));
}
