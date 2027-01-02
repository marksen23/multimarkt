import type { ReactNode } from 'react';

/**
 * Leiste am unteren Rand, oberhalb der mobilen Navigation. Der Kamera-Knopf
 * ragt dort 16 px plus 4 px Ring über die Navigation hinaus. Der Abstand
 * unten hält Knöpfe aus diesem Streifen heraus, sonst fängt der Kamera-Knopf
 * Tipps auf ihre Unterkante ab.
 */
export const ACTION_BAR_CLASS =
  'sticky bottom-above-nav z-10 -mx-4 px-4 pb-5 sm:pb-3 bg-gradient-to-t from-bg via-bg/95 to-transparent';

/** Hält die eine Primäraktion eines Screens im Daumenbereich. */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className={`${ACTION_BAR_CLASS} pt-6`}>
      <div className="flex gap-2 [&>*]:flex-1">{children}</div>
    </div>
  );
}
