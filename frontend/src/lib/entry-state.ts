import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const PREFIX = 'entry:';

export function entryStateKey(locationKey: string, name: string): string {
  return `${PREFIX}${locationKey}:${name}`;
}

/** Liest einen gemerkten Wert. Unlesbares oder Fremdes zählt als „nichts gemerkt“. */
export function readEntryState<T>(raw: string | null, isValid: (value: unknown) => value is T): T | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isValid(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Zustand, der zu einem Eintrag im Browser-Verlauf gehört: „Zurück“ bringt ihn
 * wieder, ein neuer Aufruf der Seite beginnt frisch. Anders als ein Wert in
 * der URL lässt er sich bei jedem Tastendruck schreiben (Safari begrenzt
 * Änderungen am Verlauf auf 100 in 30 Sekunden).
 */
export function useEntryState<T>(
  name: string,
  initial: T,
  isValid: (value: unknown) => value is T,
): [T, (value: T) => void] {
  const { key } = useLocation();
  const [value, setValue] = useState<T>(() => {
    try {
      return readEntryState(sessionStorage.getItem(entryStateKey(key, name)), isValid) ?? initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(entryStateKey(key, name), JSON.stringify(value));
    } catch {
      /* Ohne Speicher gilt der Zustand nur, solange die Seite offen ist. */
    }
  }, [key, name, value]);

  return [value, setValue];
}
