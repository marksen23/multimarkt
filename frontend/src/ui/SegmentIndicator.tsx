import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Gleitender Aktiv-Hintergrund für Segment-Gruppen mit gleich breiten Optionen
 * (role="tablist" / "radiogroup", oder role="group" mit aria-pressed).
 * Die Gruppe braucht `relative`, die
 * Optionen `tw-seg` und ihr Inhalt `tw-seg-label`; die Optik des gewählten
 * Zustands (Fläche + Rand) trägt der Indikator, die Textfarbe wechselt die
 * Option selbst sofort.
 *
 * Für Filter-Pills mit unterschiedlicher Breite ungeeignet: die Größe wird
 * sofort gesetzt, nur die Position gleitet.
 */
export function useSegmentIndicator<T extends HTMLElement>(selected: unknown) {
  // Callback-Ref statt useRef: die Gruppe kann bedingt gerendert werden und
  // muss dann beim Erscheinen platziert werden, nicht erst bei der nächsten Auswahl.
  const [group, setGroup] = useState<T | null>(null);
  const placed = useRef(false);

  // Platziert den Indikator auf der gewählten Option. `animate=false` springt
  // (erste Platzierung, Größenänderung der Gruppe), sonst gleitet er.
  const place = useCallback(
    (animate: boolean) => {
      if (!group) return;
      const ind = group.querySelector<HTMLElement>(':scope > [data-indicator]');
      const sel = group.querySelector<HTMLElement>(
        ':scope > [aria-selected="true"], :scope > [aria-checked="true"], :scope > [aria-pressed="true"]',
      );
      if (!ind) return;
      if (!sel) {
        ind.style.opacity = '0';
        placed.current = false;
        return;
      }
      const jump = !animate || !placed.current;
      if (jump) ind.style.transition = 'none';
      ind.style.width = `${sel.offsetWidth}px`;
      ind.style.height = `${sel.offsetHeight}px`;
      ind.style.setProperty('--tw-x', `${sel.offsetLeft}px`);
      ind.style.setProperty('--tw-y', `${sel.offsetTop}px`);
      ind.style.opacity = '1';
      if (jump) {
        void ind.offsetWidth; // Position übernehmen, bevor die Transition wieder greift
        ind.style.transition = '';
      }
      placed.current = true;
    },
    [group],
  );

  useLayoutEffect(() => {
    if (!group) placed.current = false;
    else place(true);
  }, [group, selected, place]);

  // Umbruch/Breakpoint (z. B. 3 → 5 Spalten): ohne Gleiten nachziehen. Eigener
  // Effekt nur pro Gruppe, damit der erste Observer-Callback nicht jede
  // Auswahl-Animation abbricht.
  useEffect(() => {
    if (!group) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return; }
      place(false);
    });
    ro.observe(group);
    return () => ro.disconnect();
  }, [group, place]);

  return setGroup;
}

export function SegmentIndicator({ className }: { className: string }) {
  return (
    <span
      data-indicator
      aria-hidden="true"
      className={`tw-indicator tw-over left-0 top-0 rounded-control border opacity-0 ${className}`}
    />
  );
}
