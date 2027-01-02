const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Heute'],
  [/^\/bestand$/, 'Bestand'],
  [/^\/mehr$/, 'Mehr'],
  [/^\/new$/, 'Neuer Artikel'],
  [/^\/items\/[^/]+\/verhandlung$/, 'Verhandlung'],
  [/^\/items\/[^/]+$/, 'Artikel'],
  [/^\/verkaeufe$/, 'Verkäufe'],
  [/^\/sicherung$/, 'Sicherung'],
  [/^\/ankauf$/, 'Ankauf'],
  [/^\/bundles$/, 'Bundles'],
  [/^\/bundles\/new$/, 'Neues Bundle'],
  [/^\/bundles\/[^/]+$/, 'Bundle'],
  [/^\/account$/, 'Konto'],
  [/^\/einrichtung$/, 'Einrichtung'],
  [/^\/mitteilungen$/, 'Mitteilungen'],
  [/^\/vorlagen$/, 'Vorlagen'],
  [/^\/einkaufspreise$/, 'Einkaufspreise'],
  [/^\/etiketten$/, 'Etiketten'],
  [/^\/wiedervorlage$/, 'Wiedervorlage'],
];

export function pageTitle(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const name = TITLES.find(([pattern]) => pattern.test(path))?.[1] ?? 'Seite nicht gefunden';
  return `${name} · Resale OS`;
}
