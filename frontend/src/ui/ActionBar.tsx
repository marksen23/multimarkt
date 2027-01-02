import type { ReactNode } from 'react';

/**
 * Hält die eine Primäraktion eines Screens im Daumenbereich, oberhalb der mobilen Navigation.
 * Mobil mehr Abstand unten: Der Kamera-Knopf ragt 20px über die Navigation und läge sonst auf der Aktion.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-above-nav z-10 -mx-4 px-4 pt-6 pb-6 sm:pb-3 bg-gradient-to-t from-bg via-bg/95 to-transparent">
      <div className="flex gap-2 [&>*]:flex-1">{children}</div>
    </div>
  );
}
