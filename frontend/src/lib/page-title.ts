import { useEffect } from 'react';

export const APP_NAME = 'Resale OS';

export function pageTitle(title: string | null | undefined): string {
  const own = title?.trim();
  return own ? `${own} · ${APP_NAME}` : APP_NAME;
}

/** Eigener Titel je Seite, für Tabs, Verlauf und Screenreader. */
export function usePageTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = pageTitle(title);
  }, [title]);
}
