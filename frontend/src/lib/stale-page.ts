const KEY = 'page-reload-at';
const PAUSE_MS = 30_000;

/**
 * Nach einem Deploy heißen die Dateien der Seiten anders. Ein offener Tab
 * findet die alten dann nicht mehr und lädt einmal neu. Schlägt es gleich
 * wieder fehl, liegt es nicht am Deploy, und die Seite zeigt den Fehler.
 */
export function mayReload(storage: Pick<Storage, 'getItem' | 'setItem'>, now: number): boolean {
  try {
    const last = storage.getItem(KEY);
    if (last !== null && now - Number(last) < PAUSE_MS) return false;
    storage.setItem(KEY, String(now));
    return true;
  } catch {
    // Ohne Speicher ließe sich eine Schleife nicht erkennen.
    return false;
  }
}
