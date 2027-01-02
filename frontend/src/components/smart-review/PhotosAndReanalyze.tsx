import { Button, Field, Icon, inputClass } from '../../ui';

export function PhotosAndReanalyze({
  newPhotos,
  uploadingPhotos,
  uploadProgress,
  reanalyzing,
  anyActionInProgress,
  onNewPhotos,
  onUpload,
  onReanalyze,
  hint,
  onHint,
}: {
  newPhotos: File[];
  uploadingPhotos: boolean;
  uploadProgress: number;
  reanalyzing: boolean;
  anyActionInProgress: boolean;
  onNewPhotos: (fn: (prev: File[]) => File[]) => void;
  onUpload: () => void;
  onReanalyze: () => void;
  hint: string;
  onHint: (value: string) => void;
}) {
  return (
    <>
      <div className="space-y-2">
        <label className="flex items-center justify-center gap-2 w-full min-h-11 py-2 border border-dashed border-line rounded-control text-label text-ink-muted hover:bg-surface-hover cursor-pointer">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            multiple
            className="sr-only"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              onNewPhotos((prev) => [...prev, ...files]);
              e.target.value = '';
            }}
          />
          <Icon name="plus" size={15} />
          Fotos hinzufügen
        </label>
        {newPhotos.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="flex-1 text-label font-normal text-ink-muted truncate">
              {newPhotos.length} Foto{newPhotos.length !== 1 ? 's' : ''} ausgewählt
            </span>
            <button
              type="button"
              onClick={() => onNewPhotos(() => [])}
              aria-label="Auswahl verwerfen"
              className="tw-tap text-ink-faint hover:text-danger"
            >
              <Icon name="x" size={15} />
            </button>
            <Button
              size="sm"
              loading={uploadingPhotos}
              disabled={uploadingPhotos || anyActionInProgress}
              onClick={onUpload}
            >
              {uploadingPhotos && uploadProgress > 0
                ? `${Math.round(uploadProgress * 100)} %`
                : 'Hochladen & neu analysieren'}
            </Button>
          </div>
        )}
      </div>
      <Field label="Hinweis für die nächste Analyse" hint="Optional, z.B. Marke oder Modell. Was nicht auf dem Foto steht, bleibt unsicher.">
        <input
          value={hint}
          onChange={(event) => onHint(event.target.value)}
          placeholder="z.B. es ist eine Bosch Bohrmaschine"
          aria-label="Hinweis für die KI"
          maxLength={200}
          className={inputClass}
        />
      </Field>
      <Button
        variant="secondary"
        size="sm"
        block
        icon="refresh"
        loading={reanalyzing}
        disabled={reanalyzing || anyActionInProgress}
        onClick={onReanalyze}
      >
        KI-Analyse wiederholen
      </Button>
    </>
  );
}
