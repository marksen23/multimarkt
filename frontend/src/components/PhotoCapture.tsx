import { useEffect, useRef, useState } from 'react';
import { itemsApi } from '../api/items';
import { moveItem } from '../lib/photo-order';
import { Button, Icon, Notice, Spinner } from '../ui';
import { VolatilePhotoStorageNotice } from './VolatilePhotoStorageNotice';

/**
 * README §3 Schritt 1 "Foto-Erfassung": der gesamte Workflow beginnt mit
 * dem Foto, nicht mit einem Formular. `capture="environment"` öffnet auf
 * Mobilgeräten direkt die Rückkamera (PWA-Nutzung, Schritt 6).
 *
 * `itemId` ist optional: die "Optimieren"-Aktion (§9e-Ergänzung, Nano
 * Banana) braucht ein bereits angelegtes Item (POST /items/:id/optimize-
 * photo) — beim allerersten Foto-Auswahlschritt vor der Item-Erstellung
 * (NewItemPage) gibt es das noch nicht, dort bleibt der Button einfach weg.
 */
export function PhotoCapture({
  files,
  onChange,
  itemId,
  storageNotice = true,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  itemId?: string;
  storageNotice?: boolean;
}) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [optimizingIndex, setOptimizingIndex] = useState<number | null>(null);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [confirmRemoveIndex, setConfirmRemoveIndex] = useState<number | null>(null);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    onChange([...files, ...Array.from(list)]);
  };

  const removeAt = (index: number) => {
    onChange(files.filter((_, i) => i !== index));
    setConfirmRemoveIndex(null);
  };

  const move = (index: number, direction: -1 | 1) => {
    onChange(moveItem(files, index, direction));
    setConfirmRemoveIndex(null);
  };

  // Kleine Thumbnails im 3er-Grid sind leicht aus Versehen zu treffen —
  // erster Tap fragt nach, statt das Foto sofort ohne Rückfrage zu
  // entfernen (Foto ist danach nicht mehr wiederherstellbar).
  const requestRemove = (index: number) => {
    if (confirmRemoveIndex === index) {
      removeAt(index);
    } else {
      setConfirmRemoveIndex(index);
      setTimeout(() => setConfirmRemoveIndex((current) => (current === index ? null : current)), 2500);
    }
  };

  const optimize = async (index: number) => {
    if (!itemId) return;
    setOptimizingIndex(index);
    setOptimizeError(null);
    try {
      const result = await itemsApi.optimizePhoto(itemId, files[index]);
      if (result.url) {
        // Bewusst kein automatischer Ersatz des Originals (§9d-Prinzip
        // "keine Automatik ohne Bestätigung") — öffnet das optimierte
        // Bild zum Vergleich, der Mensch entscheidet, ob er es
        // stattdessen als eigenes Foto hochlädt.
        window.open(result.url, '_blank');
      } else {
        setOptimizeError('Optimierung fehlgeschlagen — Originalfoto bleibt unverändert.');
      }
    } catch {
      setOptimizeError('Optimierung fehlgeschlagen — Originalfoto bleibt unverändert.');
    } finally {
      setOptimizingIndex(null);
    }
  };

  return (
    <div className="space-y-3">
      {storageNotice && <VolatilePhotoStorageNotice />}
      {previews.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {previews.map((src, i) => (
            <div key={src} className="space-y-1">
              <div className="relative aspect-square rounded-control overflow-hidden border border-line">
                <img src={src} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => requestRemove(i)}
                  className={
                    confirmRemoveIndex === i
                      ? 'tw-tap absolute top-1 right-1 h-7 px-2 rounded-full bg-danger text-danger-ink text-label flex items-center justify-center backdrop-blur'
                      : 'tw-tap absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur'
                  }
                  aria-label={confirmRemoveIndex === i ? `Foto ${i + 1} wirklich entfernen?` : `Foto ${i + 1} entfernen`}
                >
                  {confirmRemoveIndex === i ? 'Entfernen?' : <Icon name="x" size={15} strokeWidth={2.2} />}
                </button>
                {itemId && (
                  <button
                    type="button"
                    onClick={() => optimize(i)}
                    disabled={optimizingIndex === i}
                    className="absolute bottom-1 left-1 right-1 min-h-11 rounded-control bg-black/60 text-white text-label flex items-center justify-center gap-1 disabled:opacity-60 backdrop-blur"
                  >
                    {optimizingIndex === i ? <Spinner /> : <Icon name="sparkle" size={13} />}
                    {optimizingIndex === i ? 'Optimiert…' : 'Optimieren'}
                  </button>
                )}
              </div>
              <p className="text-micro normal-case tracking-normal text-ink-faint text-center">
                {i === 0 ? 'Titelbild' : `Foto ${i + 1}`}
              </p>
              {files.length > 1 && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label={`Foto ${i + 1} nach vorn`}
                    className="flex-1 h-11 rounded-control border border-line text-ink-muted flex items-center justify-center disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Icon name="chevronLeft" size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === files.length - 1}
                    aria-label={`Foto ${i + 1} nach hinten`}
                    className="flex-1 h-11 rounded-control border border-line text-ink-muted flex items-center justify-center disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Icon name="chevronRight" size={16} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {optimizeError && <Notice tone="danger">{optimizeError}</Notice>}

      {files.length === 0 ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="w-full p-6 rounded-card border-2 border-dashed border-line text-ink-muted hover:border-accent hover:bg-accent-soft/40 hover:text-accent flex flex-col items-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Icon name="camera" size={26} />
            <span className="text-body font-semibold">Fotos aufnehmen</span>
            <span className="text-label font-normal">Mehrere Aufnahmen. Das erste Foto wird das Titelbild.</span>
          </button>
          <Button variant="secondary" block icon="image" onClick={() => galleryInputRef.current?.click()}>
            Aus der Galerie
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" icon="camera" onClick={() => cameraInputRef.current?.click()}>
            Weiteres Foto
          </Button>
          <Button variant="secondary" icon="image" onClick={() => galleryInputRef.current?.click()}>
            Aus der Galerie
          </Button>
        </div>
      )}

      {/* Camera input — opens rear camera directly */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {/* Gallery input — opens file picker / photo library */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
