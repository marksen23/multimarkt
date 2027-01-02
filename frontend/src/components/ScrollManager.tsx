import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const STORE = 'scroll-positions';
/** So lange darf eine Seite nachladen, bis die alte Position erreichbar ist. */
const RESTORE_MS = 1500;

function load(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORE) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/**
 * Neue Seiten beginnen oben, „Zurück“ und „Vor“ landen an der alten Stelle.
 * Der Browser kann das bei einer App mit eigenem Routing nicht selbst: Er
 * stellt die Position wieder her, bevor die Seite ihren Inhalt hat.
 */
export function ScrollManager() {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const positions = useRef<Record<string, number>>(load());
  const current = useRef(key);
  const lastPath = useRef(pathname);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const remember = () => {
      positions.current[current.current] = window.scrollY;
    };
    const persist = () => {
      try {
        sessionStorage.setItem(STORE, JSON.stringify(positions.current));
      } catch {
        /* Ohne Speicher gilt die Position nur bis zum Neuladen. */
      }
    };
    window.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('pagehide', persist);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('pagehide', persist);
      window.history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    const samePage = lastPath.current === pathname;
    lastPath.current = pathname;
    // Ab hier gehören Scroll-Ereignisse zum neuen Eintrag.
    const target = positions.current[key];
    current.current = key;

    if (type !== 'POP') {
      // Filter und Suche ändern nur die Adresse derselben Seite.
      if (!samePage) window.scrollTo(0, 0);
      return;
    }
    if (target === undefined) return;

    // Die Seite lädt oft noch nach. Versuchen, bis die Stelle erreichbar ist
    // oder der Nutzer selbst scrollt.
    let frame = 0;
    const started = performance.now();
    const stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
    const attempt = () => {
      window.scrollTo(0, target);
      const reached = Math.abs(window.scrollY - target) <= 1;
      if (reached || performance.now() - started > RESTORE_MS) stop();
      else frame = requestAnimationFrame(attempt);
    };
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', stop);
    attempt();
    return stop;
  }, [key, pathname, type]);

  return null;
}
