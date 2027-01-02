import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ItemPhoto } from '../api/types';
import {
  isPhotoShot,
  PHOTO_SHOT_LABELS,
  type MissingPhotoShot,
  type PhotoShotNeed,
} from '../category/photo-briefing';
import {
  enhancementProgress,
  photoTipLines,
  publishVersionHint,
  showingEnhanced,
  shownPhotoUrl,
} from '../lib/photo-display';
import { moveItem } from '../lib/photo-order';
import { Button, Icon, SegmentIndicator, Sheet, inputClass, useDialogFocus, useSegmentIndicator } from '../ui';

/**
 * Fotogalerie pro Artikel. Sobald die Kategorie feststeht, trägt jedes
 * Foto eine Aufnahme (Gesamtes Stück, Etikett, …). Die Zuordnung ist frei,
 * Speichern hängt nicht daran.
 */
export function PhotoGallery({
  photos,
  requiredShots = [],
  missingShots = [],
  busy,
  onShotChange,
  onAdd,
  onPrefer,
  onMakeCover,
  onReorder,
  onDelete,
}: {
  photos: ItemPhoto[];
  requiredShots?: PhotoShotNeed[];
  missingShots?: MissingPhotoShot[];
  busy?: boolean;
  onShotChange?: (photoId: string, shot: string | null) => void;
  onAdd?: (file: File, shot: string | null) => void;
  onPrefer?: (photoId: string, preferEnhanced: boolean) => void;
  onMakeCover?: (photoId: string) => void;
  onReorder?: (photoIds: string[]) => void;
  onDelete?: (photoId: string) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Die ID statt der Stelle: beim Verschieben bleibt dasselbe Foto offen.
  const [openId, setOpenId] = useState<string | null>(null);
  const lightbox = photos.findIndex((photo) => photo.id === openId);
  const [deleting, setDeleting] = useState<string | null>(null);
  const deletingPhoto = photos.find((photo) => photo.id === deleting);
  const missingKey = missingShots.map((shot) => shot.shot).join('|');
  const [picked, setPicked] = useState<string | null>(null);
  const [pickedFor, setPickedFor] = useState(missingKey);
  if (pickedFor !== missingKey) {
    setPickedFor(missingKey);
    setPicked(null);
  }
  const nextShot = picked ?? missingShots[0]?.shot ?? '';
  const progress = enhancementProgress(photos);
  const tips = photoTipLines(photos);
  const versionHint = publishVersionHint(photos);
  const suggestedIndex = photos.findIndex((photo, index) => photo.suggestedCover && index > 0);

  const openPhoto = lightbox >= 0 ? photos[lightbox] : undefined;
  const openOptions = [...requiredShots];
  const openShot = openPhoto?.shot;
  if (isPhotoShot(openShot) && !openOptions.some((shot) => shot.shot === openShot)) {
    openOptions.unshift({ shot: openShot, label: PHOTO_SHOT_LABELS[openShot] });
  }
  const editHint =
    photos.length > 1
      ? 'Foto antippen, um Version, Aufnahme oder Reihenfolge zu ändern.'
      : 'Foto antippen, um Version oder Aufnahme zu ändern.';

  if (photos.length === 0 && !onAdd) return null;

  const addFile = (list: FileList | null) => {
    const file = list?.[0];
    if (!file || !onAdd) return;
    onAdd(file, nextShot || null);
  };

  return (
    <div className="space-y-3">
      {progress.active && progress.text && (
        <div className="space-y-1.5" role="status">
          <p className="text-label text-ink-muted">{progress.text}</p>
          <p className="text-label font-normal text-ink-faint">
            Die fertige Version geht an eBay und in die Kleinanzeigen-ZIP. Solange sie noch läuft, wird das Original genommen.
          </p>
          <div
            className="tw-progress h-1.5 rounded-full bg-line"
            style={{ '--tw-progress': progress.total === 0 ? 0 : progress.done / progress.total } as CSSProperties}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            aria-label="Foto-Verbesserung"
          >
            <div className="h-full bg-accent" />
          </div>
        </div>
      )}

      {suggestedIndex >= 0 && onMakeCover && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line px-3 py-2">
          <p className="text-label text-ink min-w-0">Foto {suggestedIndex + 1} eignet sich besser als Titelbild.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onMakeCover(photos[suggestedIndex].id)}
            className="shrink-0 min-h-11 px-3 rounded-control bg-accent-soft text-accent text-label font-semibold disabled:opacity-60"
          >
            Als Titelbild
          </button>
        </div>
      )}

      {photos.length > 0 && (
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, i) => {
          return (
          <div key={photo.id} className="space-y-1">
          <button
            type="button"
            onClick={() => setOpenId(photo.id)}
            className="tw-press tw-flat tw-wide relative aspect-square w-full rounded-control overflow-hidden border border-line hover:opacity-90 [--tw-hover-fill:transparent] focus:outline-none focus:ring-2 focus:ring-accent-soft"
            aria-label={`Foto ${i + 1} vergrößern`}
          >
            <img src={shownPhotoUrl(photo)} alt="" className="w-full h-full object-cover" />
            {i === 0 && (
              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-micro">
                Titelbild
              </span>
            )}
          </button>
          {(photo.enhancementStatus === 'pending' || photo.enhancementStatus === 'processing') && (
            <p className="text-micro normal-case tracking-normal text-ink-faint text-center">Wird verbessert</p>
          )}
          {photo.enhancementStatus === 'failed' && (
            <p className="text-micro normal-case tracking-normal text-ink-faint text-center">Original bleibt</p>
          )}
          {isPhotoShot(photo.shot) && (
            <p className="truncate text-label font-normal text-ink-muted text-center">{PHOTO_SHOT_LABELS[photo.shot]}</p>
          )}
          </div>
          );
        })}
      </div>
      )}

      {photos.length > 0 && (onPrefer || onShotChange || onMakeCover) && (
        <p className="text-label font-normal text-ink-faint">{editHint}</p>
      )}

      {tips.length > 0 && (
        <ul className="space-y-1.5">
          {tips.map((tip) => (
            <li key={`${tip.label}-${tip.message}`} className="text-label font-normal text-ink-muted">
              <span className="font-semibold text-ink">{tip.label}.</span> {tip.message}
            </li>
          ))}
        </ul>
      )}

      {versionHint && <p className="text-label font-normal text-ink-faint">{versionHint}</p>}

      {onAdd && (
        <div className="flex gap-2">
          {requiredShots.length > 0 && (
            <select
              aria-label="Aufnahme für das nächste Foto"
              value={nextShot}
              disabled={busy}
              onChange={(event) => setPicked(event.target.value)}
              className="min-w-0 flex-1 min-h-11 text-label border border-line rounded-control px-2 py-2 bg-surface text-ink outline-none focus:border-accent"
            >
              <option value="">Ohne Zuordnung</option>
              {requiredShots.map((shot) => (
                <option key={shot.shot} value={shot.shot}>
                  {shot.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="shrink-0 min-h-11 px-3 py-2 rounded-control border border-line text-label font-semibold text-ink-muted hover:border-accent hover:text-accent disabled:opacity-60"
          >
            Foto hinzufügen
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              addFile(event.target.files);
              event.target.value = '';
            }}
          />
        </div>
      )}

      {lightbox >= 0 && (
        <PhotoLightbox
          photos={photos}
          index={lightbox}
          onChange={(index) => setOpenId(photos[index].id)}
          onClose={() => setOpenId(null)}
        >
          {openPhoto && openPhoto.enhancementStatus === 'ready' && openPhoto.enhancedUrl && onPrefer && (
            <VersionToggle
              key={openPhoto.id}
              index={lightbox}
              enhanced={showingEnhanced(openPhoto)}
              busy={busy ?? false}
              onPick={(useEnhanced) => onPrefer(openPhoto.id, useEnhanced)}
            />
          )}
          {openPhoto && requiredShots.length > 0 && onShotChange && (
            <select
              aria-label={`Aufnahme für Foto ${lightbox + 1}`}
              value={openPhoto.shot ?? ''}
              disabled={busy}
              onChange={(event) => onShotChange(openPhoto.id, event.target.value || null)}
              className={`${inputClass} h-11 max-w-xs`}
            >
              <option value="">Aufnahme wählen…</option>
              {openOptions.map((shot) => (
                <option key={shot.shot} value={shot.shot}>
                  {shot.label}
                </option>
              ))}
            </select>
          )}
          {photos.length > 1 && onMakeCover && onReorder && onDelete && (
            <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Foto bearbeiten">
              <LightboxAction disabled={busy || lightbox === 0} onClick={() => onMakeCover(photos[lightbox].id)}>
                Titelbild
              </LightboxAction>
              <LightboxAction
                disabled={busy || lightbox === 0}
                onClick={() => onReorder(moveItem(photos, lightbox, -1).map((photo) => photo.id))}
              >
                Nach vorn
              </LightboxAction>
              <LightboxAction
                disabled={busy || lightbox === photos.length - 1}
                onClick={() => onReorder(moveItem(photos, lightbox, 1).map((photo) => photo.id))}
              >
                Nach hinten
              </LightboxAction>
              <LightboxAction
                disabled={busy}
                onClick={() => {
                  setDeleting(photos[lightbox].id);
                  setOpenId(null);
                }}
              >
                Löschen
              </LightboxAction>
            </div>
          )}
        </PhotoLightbox>
      )}

      <Sheet open={deleting !== null} onClose={() => setDeleting(null)} title="Foto löschen?">
        <div className="flex items-start gap-3 mb-4">
          {deletingPhoto && (
            <img src={shownPhotoUrl(deletingPhoto)} alt="" className="w-16 h-16 shrink-0 rounded-control object-cover" />
          )}
          <p className="text-body text-ink-muted">
            Das Foto wird mit seiner verbesserten Version gelöscht. In Anzeigen, in die du es schon hochgeladen hast, bleibt es.
          </p>
        </div>
        <div className="flex gap-2 [&>*]:flex-1">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Abbrechen
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={() => {
              if (deleting && onDelete) void onDelete(deleting).then(() => setDeleting(null));
            }}
          >
            Löschen
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function LightboxAction({ disabled, onClick, children }: { disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="tw-press tw-flat h-11 px-3 rounded-control bg-white/15 text-white text-label font-semibold hover:bg-white/25 disabled:opacity-40 [--tw-hover-fill:transparent]"
    >
      {children}
    </button>
  );
}

function PhotoLightbox({
  photos,
  index,
  onChange,
  onClose,
  children,
}: {
  photos: ItemPhoto[];
  index: number;
  onChange: (i: number) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const canPrev = index > 0;
  const canNext = index < photos.length - 1;
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, true, 'button[data-autofocus]');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && canPrev) onChange(index - 1);
      if (e.key === 'ArrowRight' && canNext) onChange(index + 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, canPrev, canNext, onChange, onClose]);

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Fotogalerie"
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center outline-none"
      onClick={onClose}
    >
      {/* Main image */}
      <img
        src={shownPhotoUrl(photos[index])}
        alt=""
        className="max-h-[70vh] max-w-[90vw] object-contain rounded-control shadow-float"
        onClick={(e) => e.stopPropagation()}
      />

      {/* Close */}
      <button
        type="button"
        onClick={onClose}
        data-autofocus
        className="absolute top-3 right-3 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 tw-press tw-flat [--tw-hover-fill:transparent]"
        aria-label="Schließen"
      >
        <Icon name="x" size={20} />
      </button>

      {/* Counter */}
      {photos.length > 1 && (
        <span className="absolute top-4 left-4 text-label tabular-nums text-white/70 bg-black/30 px-2 py-1 rounded-full">
          {index + 1} / {photos.length}
        </span>
      )}

      {/* Prev */}
      {canPrev && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onChange(index - 1); }}
          className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 tw-press tw-flat [--tw-hover-fill:transparent]"
          aria-label="Vorheriges Foto"
        >
          <Icon name="chevronLeft" size={22} />
        </button>
      )}

      {/* Next */}
      {canNext && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onChange(index + 1); }}
          className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 tw-press tw-flat [--tw-hover-fill:transparent]"
          aria-label="Nächstes Foto"
        >
          <Icon name="chevronRight" size={22} />
        </button>
      )}

      {/* Aktionen und Vorschauleiste */}
      <div
        className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-3 px-4"
        onClick={(e) => e.stopPropagation()}
      >
      {children}
      {photos.length > 1 && (
        <div className="flex max-w-full gap-1.5 overflow-x-auto">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange(i)}
              className={`tw-press tw-flat w-11 h-11 rounded-control overflow-hidden border-2 flex-shrink-0 [--tw-hover-fill:transparent] ${
                i === index ? 'border-white' : 'border-white/20 opacity-60 hover:opacity-80'
              }`}
              aria-label={`Foto ${i + 1}`}
            >
              <img src={p.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}

/** Original / Verbessert pro Foto – eigene Komponente, weil die Indikator-Hook pro Gruppe läuft. */
function VersionToggle({
  index,
  enhanced,
  busy,
  onPick,
}: {
  index: number;
  enhanced: boolean;
  busy: boolean;
  onPick: (useEnhanced: boolean) => void;
}) {
  const group = useSegmentIndicator<HTMLDivElement>(enhanced);
  return (
    <div ref={group} className="relative grid grid-cols-2 gap-1 w-full max-w-xs rounded-control bg-surface p-1" role="group" aria-label={`Version für Foto ${index + 1}`}>
      <SegmentIndicator className="border-transparent bg-ink" />
      {([false, true] as const).map((value) => {
        const active = enhanced === value;
        return (
          <button
            key={String(value)}
            type="button"
            disabled={busy || active}
            aria-pressed={active}
            onClick={() => onPick(value)}
            className={`tw-seg h-11 rounded-control border text-label ${
              active ? 'border-transparent text-bg' : 'border-line text-ink-muted'
            }`}
          >
            <span className="tw-seg-label inline-block">{value ? 'Verbessert' : 'Original'}</span>
          </button>
        );
      })}
    </div>
  );
}
