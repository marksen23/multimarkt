import { useEffect, useState } from 'react';
import { templatesApi, type ListingTemplateDraft } from '../api/templates';
import { ApiRequestError } from '../api/client';
import type { DeliveryMode, ListingTemplate } from '../api/types';
import { RESALE_CATEGORIES } from '../category/taxonomy';
import { useToast } from '../components/Toast';
import { Button, Card, Field, LoadError, Notice, PageHeader, inputClass } from '../ui';

const EMPTY: ListingTemplateDraft = {
  name: '',
  categoryFilter: '',
  deliveryMode: 'both',
  pickupNote: '',
  returnPolicyText: '',
  paymentMethodNote: '',
  packageSize: '',
  shippingCostEur: null,
  isDefault: false,
};

export function VorlagenPage() {
  const [templates, setTemplates] = useState<ListingTemplate[] | null>(null);
  const [draft, setDraft] = useState<ListingTemplateDraft>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shippingCost, setShippingCost] = useState('');
  const toast = useToast();

  const load = () =>
    templatesApi
      .list()
      .then((rows) => {
        setTemplates(rows);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiRequestError ? e.body.message : 'Vorlagen nicht erreichbar.'));

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const parsedCost = shippingCost.trim() === '' ? null : Number(shippingCost.replace(',', '.'));
      const body = {
        ...draft,
        categoryFilter: draft.categoryFilter?.trim() ? draft.categoryFilter : null,
        shippingCostEur: parsedCost != null && Number.isFinite(parsedCost) ? parsedCost : null,
      };
      const wasEditing = Boolean(editingId);
      if (editingId) await templatesApi.update(editingId, body);
      else await templatesApi.create(body);
      setDraft(EMPTY);
      setShippingCost('');
      setEditingId(null);
      toast(wasEditing ? 'Vorlage gespeichert.' : 'Vorlage angelegt.', 'success');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Speichern fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const edit = (template: ListingTemplate) => {
    setEditingId(template.id);
    setDraft({
      name: template.name,
      categoryFilter: template.categoryFilter ?? '',
      deliveryMode: template.deliveryMode,
      weightGrams: template.weightGrams,
      lengthCm: template.lengthCm,
      widthCm: template.widthCm,
      heightCm: template.heightCm,
      logisticsBulky: template.logisticsBulky,
      shippingCostEur: template.shippingCostEur,
      packageSize: template.packageSize,
      pickupNote: template.pickupNote,
      returnPolicyText: template.returnPolicyText,
      paymentMethodNote: template.paymentMethodNote,
      isDefault: template.isDefault,
    });
    setShippingCost(template.shippingCostEur == null ? '' : String(template.shippingCostEur).replace('.', ','));
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <PageHeader
        title="Vorlagen"
        subtitle="Standardwerte für Versand, Abholung, Rückgabe und Zahlung. Beim Inserieren mit einem Tipp übernehmen."
      />
      {error &&
        (templates === null ? (
          <LoadError message={error} onRetry={() => void load()} />
        ) : (
          <Notice tone="danger">{error}</Notice>
        ))}

      <Card className="p-4 space-y-3">
        <p className="text-title text-ink">{editingId ? 'Vorlage bearbeiten' : 'Neue Vorlage'}</p>
        <Field label="Name">
          <input className={inputClass} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field label="Kategorie">
          <select
            className={inputClass}
            value={draft.categoryFilter ?? ''}
            onChange={(e) => setDraft({ ...draft, categoryFilter: e.target.value })}
          >
            <option value="">Alle Kategorien</option>
            {RESALE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Lieferung">
          <select
            className={inputClass}
            value={draft.deliveryMode ?? 'both'}
            onChange={(e) => setDraft({ ...draft, deliveryMode: e.target.value as DeliveryMode })}
          >
            <option value="shipping">Versand</option>
            <option value="pickup">Abholung</option>
            <option value="both">Beides</option>
          </select>
        </Field>
        <Field label="Abholhinweis">
          <input
            className={inputClass}
            value={draft.pickupNote ?? ''}
            onChange={(e) => setDraft({ ...draft, pickupNote: e.target.value })}
          />
        </Field>
        <Field label="Rückgabe-Text">
          <textarea
            className={inputClass}
            rows={2}
            value={draft.returnPolicyText ?? ''}
            onChange={(e) => setDraft({ ...draft, returnPolicyText: e.target.value })}
          />
        </Field>
        <Field label="Zahlungsart">
          <input
            className={inputClass}
            placeholder="Bar bei Abholung, Überweisung, PayPal Freunde"
            value={draft.paymentMethodNote ?? ''}
            onChange={(e) => setDraft({ ...draft, paymentMethodNote: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Paketgröße">
            <input
              className={inputClass}
              value={draft.packageSize ?? ''}
              onChange={(e) => setDraft({ ...draft, packageSize: e.target.value })}
            />
          </Field>
          <Field label="Versandkosten €">
            <input
              className={inputClass}
              inputMode="decimal"
              value={shippingCost}
              onChange={(e) => setShippingCost(e.target.value)}
            />
          </Field>
        </div>
        <label className="flex items-center gap-3 min-h-11 text-body text-ink">
          <input
            type="checkbox"
            className="w-5 h-5"
            checked={Boolean(draft.isDefault)}
            onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
          />
          Standard-Vorlage
        </label>
        <div className="flex gap-2">
          <Button block loading={busy} disabled={!draft.name.trim()} onClick={() => void save()}>
            {editingId ? 'Änderungen speichern' : 'Vorlage anlegen'}
          </Button>
          {editingId && (
            <Button
              variant="ghost"
              onClick={() => {
                setEditingId(null);
                setDraft(EMPTY);
                setShippingCost('');
              }}
            >
              Abbrechen
            </Button>
          )}
        </div>
      </Card>

      {templates?.map((template) => (
        <Card key={template.id} className="p-4 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-title text-ink">{template.name}</p>
              <p className="text-label text-ink-muted">
                {template.categoryFilter ?? 'Alle Kategorien'}
                {template.isDefault ? ' · Standard' : ''}
                {' · '}
                {template.deliveryMode === 'pickup' ? 'Abholung' : template.deliveryMode === 'shipping' ? 'Versand' : 'Beides'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => edit(template)}>
                Bearbeiten
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  void templatesApi.remove(template.id).then(() => {
                    toast('Vorlage gelöscht.', 'success');
                    return load();
                  });
                }}
              >
                Löschen
              </Button>
            </div>
          </div>
          {template.pickupNote && <p className="text-body text-ink-muted">{template.pickupNote}</p>}
          {template.paymentMethodNote && <p className="text-label text-ink-faint">{template.paymentMethodNote}</p>}
        </Card>
      ))}
    </div>
  );
}
