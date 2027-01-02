import { useMemo, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { itemsApi } from '../api/items';
import type { ItemDetail } from '../api/types';
import { categoryGaps, factLabel } from '../category/taxonomy';
import { ActionBar, Button, Card, Field, Icon, Notice, inputClass, useSegmentIndicator } from '../ui';
import { ConditionPicker } from './smart-review/ConditionPicker';
import { InferredAttributeList } from './smart-review/InferredAttributeList';
import { MissingFacts } from './smart-review/MissingFacts';
import { PhotosAndReanalyze } from './smart-review/PhotosAndReanalyze';
import { ReviewHeader } from './smart-review/ReviewHeader';

// Maps AI condition values (English enum from Gemini prompt) to display labels
const CONDITION_MAP: Record<string, string> = {
  new: 'Neu',
  like_new: 'Wie neu',
  good: 'Gut',
  fair: 'Gebraucht',
  defective: 'Defekt',
};

/** Spiegelt UNCERTAIN_CONFIDENCE in backend/src/domain/ai/vision-listing.ts */
const UNCERTAIN_BELOW = 0.65;

const HIDDEN_REVIEW_KEYS = new Set(['condition', 'title', 'description', 'searchTerms', 'model']);

const TAXONOMY_KEYS = new Set(['category', 'size', 'measurements', 'brand', 'functionChecked']);

function isUncertain(confidence: number | null | undefined): boolean {
  return typeof confidence === 'number' && confidence < UNCERTAIN_BELOW;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.body.message : fallback;
}

interface Props {
  detail: ItemDetail;
  onConfirmCondition: (condition: string) => Promise<void>;
  onConfirmAttribute: (key: string, value?: string) => Promise<void>;
  onReload: () => void;
  saving: boolean;
}

/**
 * Adaptiver Review-Flow (T09: Human-in-the-Loop).
 *
 * Zeigt nur noch, was wirklich menschliche Entscheidung braucht:
 * - UNKNOWN-Attribute (KI hatte keine Antwort) → gezielte Fragen
 * - INFERRED-Attribute (niedrige Konfidenz) → Bestätigungsprompts
 * - condition → immer menschlich bestätigt, aber KI-Vorschlag vorselektiert
 * - USER_CONFIRMED-Attribute (hohe Konfidenz ≥ 0.85) → werden nur als
 *   Zusammenfassung angezeigt, brauchen keine Aktion mehr
 */
export function SmartReviewPanel({
  detail,
  onConfirmCondition,
  onConfirmAttribute,
  onReload,
  saving,
}: Props) {
  const [reanalyzing, setReanalyzing] = useState(false);
  const [reanalyzeError, setReanalyzeError] = useState<string | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [hint, setHint] = useState('');
  const titleSource =
    detail.item.title ??
    detail.attributes.find((attribute) => attribute.attributeKey === 'title')?.attributeValue ??
    '';
  const modelSource =
    detail.attributes.find((attribute) => attribute.attributeKey === 'model')?.attributeValue ?? '';
  const descriptionSource =
    detail.attributes.find((attribute) => attribute.attributeKey === 'description')?.attributeValue ?? '';
  const draftSource = `${detail.item.updatedAt}|${titleSource}|${modelSource}|${descriptionSource}`;
  const [seenDraftSource, setSeenDraftSource] = useState(draftSource);
  const [titleOverride, setTitleOverride] = useState<string | null>(null);
  const [modelOverride, setModelOverride] = useState<string | null>(null);
  const [descriptionOverride, setDescriptionOverride] = useState<string | null>(null);
  if (seenDraftSource !== draftSource) {
    setSeenDraftSource(draftSource);
    setTitleOverride(null);
    setModelOverride(null);
    setDescriptionOverride(null);
  }
  const titleDraft = titleOverride ?? titleSource;
  const modelDraft = modelOverride ?? modelSource;
  const descriptionDraft = descriptionOverride ?? descriptionSource;

  const reanalyze = async () => {
    setReanalyzing(true);
    setReanalyzeError(null);
    try {
      await itemsApi.reanalyze(detail.item.id, hint);
      onReload();
    } catch (error) {
      setReanalyzeError(errorMessage(error, 'Re-Analyse fehlgeschlagen — bitte erneut versuchen'));
    } finally {
      setReanalyzing(false);
    }
  };

  const uploadAndReanalyze = async () => {
    if (!newPhotos.length) return;
    setUploadingPhotos(true);
    setUploadProgress(0);
    setReanalyzeError(null);
    try {
      await itemsApi.uploadMorePhotos(detail.item.id, newPhotos, (f) => setUploadProgress(f), hint);
      setNewPhotos([]);
      onReload();
    } catch (error) {
      setReanalyzeError(errorMessage(error, 'Foto-Upload fehlgeschlagen — bitte erneut versuchen'));
    } finally {
      setUploadingPhotos(false);
      setUploadProgress(0);
    }
  };
  // Pre-select the AI's condition guess if available
  const aiConditionAttr = detail.attributes.find(
    (a) => a.attributeKey === 'condition' && a.attributeValue,
  );
  const aiConditionMapped = aiConditionAttr?.attributeValue
    ? (CONDITION_MAP[aiConditionAttr.attributeValue.toLowerCase()] ?? null)
    : null;

  const [selectedCondition, setSelectedCondition] = useState<string | null>(
    detail.item.condition ?? aiConditionMapped,
  );
  const conditionGroup = useSegmentIndicator<HTMLDivElement>(selectedCondition);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [missingDrafts, setMissingDrafts] = useState<Record<string, string>>({});

  // Exclude condition from attribute lists — it's handled by the condition picker
  const nonConditionAttrs = detail.attributes.filter((a) => a.attributeKey !== 'condition');

  const gapKeys = useMemo(() => categoryGaps(detail.attributes), [detail.attributes]);
  const extraMissing = useMemo(
    () =>
      nonConditionAttrs.filter(
        (a) =>
          a.truthState === 'UNKNOWN' &&
          !TAXONOMY_KEYS.has(a.attributeKey) &&
          !HIDDEN_REVIEW_KEYS.has(a.attributeKey) &&
          !gapKeys.includes(a.attributeKey),
      ),
    [nonConditionAttrs, gapKeys],
  );
  const missingCount = gapKeys.length + extraMissing.length;
  const inferred = useMemo(
    () =>
      nonConditionAttrs
        .filter((a) => a.truthState === 'INFERRED' && !HIDDEN_REVIEW_KEYS.has(a.attributeKey))
        .sort((a, b) => Number(isUncertain(b.confidence)) - Number(isUncertain(a.confidence))),
    [nonConditionAttrs],
  );
  const autoConfirmed = useMemo(
    () =>
      detail.attributes.filter(
        (a) => a.truthState === 'USER_CONFIRMED' && !HIDDEN_REVIEW_KEYS.has(a.attributeKey),
      ),
    [detail.attributes],
  );
  const titleAttr = detail.attributes.find((attribute) => attribute.attributeKey === 'title');
  const modelAttr = detail.attributes.find((attribute) => attribute.attributeKey === 'model');
  const descriptionAttr = detail.attributes.find((attribute) => attribute.attributeKey === 'description');
  const showUncertainNote =
    isUncertain(titleAttr?.confidence) ||
    isUncertain(modelAttr?.confidence) ||
    isUncertain(descriptionAttr?.confidence) ||
    isUncertain(aiConditionAttr?.confidence) ||
    inferred.some((attribute) => isUncertain(attribute.confidence));

  const totalQuestions = missingCount + inferred.length + 1; // +1 for condition
  const answeredQuestions =
    (selectedCondition !== null ? 1 : 0) +
    inferred.filter((a) => a.truthState === 'USER_CONFIRMED').length;
  const isConditionConfirmed = detail.item.condition !== null;
  const canSave = selectedCondition !== null;
  const anyActionInProgress = saving || savingKey !== null;

  const flushDrafts = async () => {
    const title = titleDraft.trim();
    if (title && title !== (detail.item.title ?? '').trim()) {
      await itemsApi.updateTitle(detail.item.id, title);
      await itemsApi.confirmAttribute(detail.item.id, 'title', title);
    }
    const model = modelDraft.trim();
    if (model && model !== (modelAttr?.attributeValue ?? '').trim()) {
      await itemsApi.confirmAttribute(detail.item.id, 'model', model);
    }
    const description = descriptionDraft.trim();
    if (description && description !== (descriptionAttr?.attributeValue ?? '').trim()) {
      await itemsApi.confirmAttribute(detail.item.id, 'description', description);
    }
  };

  const confirmAttr = async (key: string, value?: string) => {
    setSavingKey(key);
    try {
      await onConfirmAttribute(key, value);
      setEditingKey(null);
      setEditValue('');
    } finally {
      setSavingKey(null);
    }
  };

  // Determine if this is a "one-tap" scenario (only condition needed)
  const isOneTap = missingCount === 0 && inferred.length === 0;

  return (
    <div>
      <ReviewHeader
        isOneTap={isOneTap}
        missingCount={missingCount}
        inferredCount={inferred.length}
        autoConfirmedCount={autoConfirmed.length}
        attributes={detail.attributes}
        reanalyzeError={reanalyzeError}
        totalQuestions={totalQuestions}
        answeredQuestions={answeredQuestions}
      />

      <div className="p-4 space-y-4">
        <ConditionPicker
          isConditionConfirmed={isConditionConfirmed}
          aiConditionMapped={aiConditionMapped}
          aiUncertain={isUncertain(aiConditionAttr?.confidence)}
          selectedCondition={selectedCondition}
          onSelect={setSelectedCondition}
          conditionGroup={conditionGroup}
        />

        <Card className="p-4 space-y-4">
          {showUncertainNote && (
            <Notice tone="warning">
              Gelb markierte Angaben sind unsicher. Ein Foto vom Etikett oder Typenschild und ein kurzer Hinweis
              verbessern die nächste Analyse.
            </Notice>
          )}
          <Field
            label="Titel"
            hint={
              titleAttr?.attributeValue
                ? isUncertain(titleAttr.confidence)
                  ? 'Unsicher — bitte kurz prüfen'
                  : 'Vorschlag aus den Fotos'
                : detail.item.title
                  ? 'Dein Titel. Die Analyse ersetzt ihn nicht.'
                  : 'Wird aus den Fotos vorgeschlagen, sobald die Analyse etwas erkennt'
            }
          >
            <input
              value={titleDraft}
              onChange={(event) => setTitleOverride(event.target.value)}
              placeholder="z.B. Bosch GBH 2-28 F Schlagbohrmaschine"
              aria-label="Titel"
              className={inputClass}
            />
          </Field>
          <Field
            label="Modell"
            hint={
              !modelAttr?.attributeValue
                ? 'Nur ausfüllen, wenn es auf dem Etikett oder Typenschild steht'
                : isUncertain(modelAttr.confidence)
                  ? 'Unsicher — nur übernehmen, wenn es lesbar ist'
                  : 'Vom Typenschild oder Etikett'
            }
          >
            <input
              value={modelDraft}
              onChange={(event) => setModelOverride(event.target.value)}
              placeholder="z.B. GBH 2-28 F"
              aria-label="Modell"
              className={inputClass}
            />
          </Field>
          <Field
            label="Beschreibung"
            hint={
              !descriptionAttr?.attributeValue
                ? 'Kurzer Text aus dem, was auf den Fotos zu sehen ist'
                : isUncertain(descriptionAttr.confidence)
                  ? 'Unsicher — bitte kurz prüfen'
                  : 'Zwei bis vier Sätze aus den Fotos'
            }
          >
            <textarea
              value={descriptionDraft}
              onChange={(event) => setDescriptionOverride(event.target.value)}
              placeholder="Was es ist, welcher Zustand, welche Mängel"
              aria-label="Beschreibung"
              rows={4}
              className={inputClass}
            />
          </Field>
        </Card>

        <MissingFacts
          gapKeys={gapKeys}
          extraMissing={extraMissing}
          missingDrafts={missingDrafts}
          savingKey={savingKey}
          anyActionInProgress={anyActionInProgress}
          onDraft={(key, value) => setMissingDrafts((prev) => ({ ...prev, [key]: value }))}
          onConfirm={(key, value) => void confirmAttr(key, value)}
        />

        <InferredAttributeList
          inferred={inferred}
          editingKey={editingKey}
          editValue={editValue}
          savingKey={savingKey}
          anyActionInProgress={anyActionInProgress}
          onEdit={(key, value) => {
            setEditingKey(key);
            setEditValue(value);
          }}
          onEditValue={setEditValue}
          onConfirm={(key, value) => void confirmAttr(key, value)}
        />

        {/* Auto-confirmed summary */}
        {autoConfirmed.length > 0 && (
          <details className="group">
            <summary className="flex items-center gap-2 cursor-pointer select-none min-h-11 py-1 px-1">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              <span className="text-micro uppercase text-ink-muted">
                {autoConfirmed.length} Angaben erkannt
              </span>
              <Icon
                name="chevronRight"
                size={14}
                className="ml-auto text-ink-faint rotate-90 group-open:-rotate-90 transition-transform"
              />
            </summary>
            <Card className="mt-2 p-4 grid grid-cols-2 gap-3">
              {autoConfirmed.map((a) => (
                <div key={a.id}>
                  <span className="text-micro uppercase text-ink-faint block">
                    {factLabel(a.attributeKey)}
                  </span>
                  <span className="font-semibold text-ink text-body truncate block">
                    {a.attributeValue}
                  </span>
                </div>
              ))}
            </Card>
          </details>
        )}
        {/* Add more photos + re-analyze — collapsed when only condition remains */}
        {isOneTap ? (
          <details className="group">
            <summary className="flex items-center gap-2 cursor-pointer select-none min-h-11 py-1 px-1 text-label text-ink-faint list-none">
              <Icon name="chevronRight" size={14} className="group-open:rotate-90 transition-transform" />
              Fotos hinzufügen / neu analysieren
            </summary>
            <div className="mt-2 space-y-2">
              <PhotosAndReanalyze
                newPhotos={newPhotos}
                uploadingPhotos={uploadingPhotos}
                uploadProgress={uploadProgress}
                reanalyzing={reanalyzing}
                anyActionInProgress={anyActionInProgress}
                onNewPhotos={setNewPhotos}
                onUpload={() => void uploadAndReanalyze()}
                onReanalyze={() => void reanalyze()}
                hint={hint}
                onHint={setHint}
              />
            </div>
          </details>
        ) : (
          <PhotosAndReanalyze
            newPhotos={newPhotos}
            uploadingPhotos={uploadingPhotos}
            uploadProgress={uploadProgress}
            reanalyzing={reanalyzing}
            anyActionInProgress={anyActionInProgress}
            onNewPhotos={setNewPhotos}
            onUpload={() => void uploadAndReanalyze()}
            onReanalyze={() => void reanalyze()}
            hint={hint}
            onHint={setHint}
          />
        )}
      </div>

      <ActionBar>
        <Button
          size="lg"
          icon="check"
          loading={saving}
          disabled={!canSave || anyActionInProgress}
          onClick={() => {
            if (!selectedCondition) return;
            void (async () => {
              setSavingKey('drafts');
              setReanalyzeError(null);
              try {
                await flushDrafts();
              } catch (error) {
                setReanalyzeError(errorMessage(error, 'Angaben konnten nicht gespeichert werden'));
                setSavingKey(null);
                return;
              }
              setSavingKey(null);
              await onConfirmCondition(selectedCondition);
            })();
          }}
        >
          {!canSave
            ? 'Bitte Zustand auswählen'
            : isConditionConfirmed
              ? 'Zustand aktualisieren'
              : isOneTap
                ? `Bereit stellen — ${selectedCondition ?? '…'}`
                : `Zustand bestätigen${selectedCondition ? ` — ${selectedCondition}` : ''}`}
        </Button>
      </ActionBar>
    </div>
  );
}

