/* Small helpers for the page. */

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no element called ${id}`);
  return found as T;
}

/* Other games share the same web address, so names are prefixed. Storage can be blocked, and the game works without it */
const PREFIX = 'leeward.';

export function load<T>(name: string, otherwise: T): T {
  try {
    return (JSON.parse(localStorage.getItem(PREFIX + name) ?? 'null') as T | null) ?? otherwise;
  } catch {
    return otherwise;
  }
}

export function save(name: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
  } catch {
    /* Settings last until the page is closed */
  }
}
