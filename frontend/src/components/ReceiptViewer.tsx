import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button, useDialogFocus } from '../ui';

/** Belegfoto über den ganzen Bildschirm, auch über einem offenen Sheet. */
export function ReceiptViewer({
  blob,
  filename,
  onSave,
  onClose,
}: {
  blob: Blob;
  filename: string;
  onSave: () => void;
  onClose: () => void;
}) {
  const imageRef = useRef<HTMLImageElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (imageRef.current) imageRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  useDialogFocus(panelRef, true);

  useEffect(() => {
    // Escape schließt nur das Bild, nicht auch das Sheet darunter.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={filename}
      className="fixed inset-0 z-50 flex flex-col bg-surface outline-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div className="flex items-center gap-2 p-3 border-b border-line">
        <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{filename}</span>
        <Button size="sm" variant="secondary" icon="download" onClick={onSave}>
          Speichern
        </Button>
        <Button size="sm" variant="ghost" icon="x" onClick={onClose}>
          Schließen
        </Button>
      </div>
      <div className="flex-1 overflow-auto p-3">
        <img ref={imageRef} alt={filename} className="mx-auto max-w-full" />
      </div>
    </div>,
    document.body,
  );
}
