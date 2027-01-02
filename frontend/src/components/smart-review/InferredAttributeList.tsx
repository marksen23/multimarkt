import type { ItemAttribute } from '../../api/types';
import { factLabel } from '../../category/taxonomy';
import { Button, Card, inputClass } from '../../ui';

const UNCERTAIN_BELOW = 0.65;

function isUncertain(confidence: number | null | undefined): boolean {
  return typeof confidence === 'number' && confidence < UNCERTAIN_BELOW;
}

export function InferredAttributeList({
  inferred,
  editingKey,
  editValue,
  savingKey,
  anyActionInProgress,
  onEdit,
  onEditValue,
  onConfirm,
}: {
  inferred: ItemAttribute[];
  editingKey: string | null;
  editValue: string;
  savingKey: string | null;
  anyActionInProgress: boolean;
  onEdit: (key: string | null, value: string) => void;
  onEditValue: (value: string) => void;
  onConfirm: (key: string, value?: string) => void;
}) {
  if (inferred.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <div className="px-4 py-2.5 bg-warning/5 border-b border-warning/20 flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-warning" />
        <span className="text-micro uppercase text-warning">KI-Vorschläge — bitte prüfen</span>
      </div>
      <div className="divide-y divide-line">
        {inferred.map((a) => (
          <div key={a.id} className={`p-3 space-y-2 ${isUncertain(a.confidence) ? 'bg-warning/10' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-micro uppercase capitalize text-ink-faint block">
                  {factLabel(a.attributeKey)}
                  {isUncertain(a.confidence) && <span className="ml-2 normal-case text-warning">Unsicher</span>}
                </span>
                <span className="font-semibold text-ink text-body truncate block">{a.attributeValue}</span>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={anyActionInProgress}
                  onClick={() => {
                    onEdit(editingKey === a.attributeKey ? null : a.attributeKey, a.attributeValue ?? '');
                  }}
                >
                  Ändern
                </Button>
                <Button
                  variant="soft"
                  size="sm"
                  icon="check"
                  aria-label="Stimmt"
                  disabled={anyActionInProgress}
                  loading={savingKey === a.attributeKey}
                  onClick={() => onConfirm(a.attributeKey)}
                />
              </div>
            </div>
            {editingKey === a.attributeKey && (
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label={factLabel(a.attributeKey)}
                  value={editValue}
                  onChange={(e) => onEditValue(e.target.value)}
                  className={`${inputClass} flex-1 min-w-0`}
                />
                <Button
                  variant="soft"
                  disabled={!editValue.trim() || anyActionInProgress}
                  loading={savingKey === a.attributeKey}
                  onClick={() => onConfirm(a.attributeKey, editValue)}
                >
                  OK
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
