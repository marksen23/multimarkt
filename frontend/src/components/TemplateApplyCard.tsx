import { useEffect, useState } from 'react';
import { templatesApi } from '../api/templates';
import { itemsApi } from '../api/items';
import { ApiRequestError } from '../api/client';
import type { Item, ListingTemplate, SuggestedTemplate } from '../api/types';
import { useToast } from './Toast';
import { Button, Card, Field, Notice, inputClass } from '../ui';

function formatCost(value: number | null): string {
  if (value == null) return '';
  return String(value).replace('.', ',');
}

export function TemplateApplyCard({
  item,
  busy,
  onApplied,
}: {
  item: Item;
  busy: boolean;
  onApplied: () => void;
}) {
  const [suggestion, setSuggestion] = useState<SuggestedTemplate | null>(null);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pickupNote, setPickupNote] = useState(item.pickupNote ?? '');
  const [returnPolicyText, setReturnPolicyText] = useState(item.returnPolicyText ?? '');
  const [paymentMethodNote, setPaymentMethodNote] = useState(item.paymentMethodNote ?? '');
  const [packageSize, setPackageSize] = useState(item.packageSize ?? '');
  const [shippingCost, setShippingCost] = useState(formatCost(item.shippingCostEur));
  const toast = useToast();
  const itemStamp = `${item.id}:${item.updatedAt}:${item.listingTemplateId ?? ''}:${item.pickupNote ?? ''}:${item.paymentMethodNote ?? ''}`;
  const [seenStamp, setSeenStamp] = useState(itemStamp);
  if (seenStamp !== itemStamp) {
    setSeenStamp(itemStamp);
    setPickupNote(item.pickupNote ?? '');
    setReturnPolicyText(item.returnPolicyText ?? '');
    setPaymentMethodNote(item.paymentMethodNote ?? '');
    setPackageSize(item.packageSize ?? '');
    setShippingCost(formatCost(item.shippingCostEur));
  }
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    let active = true;
    templatesApi
      .suggest(item.id)
      .then((next) => {
        if (!active) return;
        setSuggestion(next);
        setSelected(next.template?.id ?? next.templates[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setSuggestion({ category: null, template: null, templates: [] });
      });
    return () => {
      active = false;
    };
  }, [item.id]);

  const apply = async (overwrite: boolean) => {
    if (!selected) return;
    setError(null);
    try {
      await templatesApi.apply(item.id, selected, overwrite);
      toast(overwrite ? 'Vorlage hat die Felder ersetzt.' : 'Vorlage angewendet.', 'success');
      onApplied();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Die Vorlage ließ sich nicht anwenden.');
    }
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    setError(null);
    try {
      const cost = shippingCost.trim() === '' ? null : Number(shippingCost.replace(',', '.'));
      await itemsApi.updateListingNotes(item.id, {
        pickupNote,
        returnPolicyText,
        paymentMethodNote,
        packageSize,
        shippingCostEur: cost != null && Number.isFinite(cost) ? cost : null,
      });
      toast('Hinweise gespeichert.', 'success');
      onApplied();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Die Hinweise ließen sich nicht speichern.');
    } finally {
      setSavingNotes(false);
    }
  };

  const templates = suggestion?.templates ?? [];
  const suggested = suggestion?.template;

  return (
    <Card className="p-4 space-y-4">
      <div>
        <p className="text-title text-ink">Vorlage</p>
        <p className="text-body text-ink-muted">
          Abholhinweis, Rückgabe, Zahlung und Versand mit einem Tipp übernehmen. Schon geänderte Felder bleiben stehen.
        </p>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {templates.length === 0 ? (
        <p className="text-body text-ink-muted">Noch keine Vorlage. Lege eine unter Vorlagen an.</p>
      ) : (
        <>
          {suggested && (
            <p className="text-label text-ink-muted">
              Vorschlag{suggestion?.category ? ` für ${suggestion.category}` : ''}: {suggested.name}
            </p>
          )}
          <Field label="Vorlage wählen">
            <select
              aria-label="Vorlage wählen"
              className={inputClass}
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              {templates.map((template: ListingTemplate) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                  {template.categoryFilter ? ` · ${template.categoryFilter}` : ' · Alle Kategorien'}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button variant="secondary" disabled={busy || !selected} onClick={() => void apply(false)}>
              Vorlage anwenden
            </Button>
            <Button variant="ghost" disabled={busy || !selected} onClick={() => void apply(true)}>
              Alles ersetzen
            </Button>
          </div>
        </>
      )}

      <Field label="Abholhinweis">
        <input className={inputClass} value={pickupNote} onChange={(e) => setPickupNote(e.target.value)} />
      </Field>
      <Field label="Rückgabe-Text">
        <textarea className={inputClass} rows={2} value={returnPolicyText} onChange={(e) => setReturnPolicyText(e.target.value)} />
      </Field>
      <Field label="Zahlungsart">
        <input
          className={inputClass}
          placeholder="z.B. Bar bei Abholung"
          value={paymentMethodNote}
          onChange={(e) => setPaymentMethodNote(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Paketgröße">
          <input className={inputClass} value={packageSize} onChange={(e) => setPackageSize(e.target.value)} />
        </Field>
        <Field label="Versandkosten €">
          <input className={inputClass} inputMode="decimal" value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} />
        </Field>
      </div>
      <Button variant="secondary" block loading={savingNotes} disabled={busy} onClick={() => void saveNotes()}>
        Hinweise speichern
      </Button>
    </Card>
  );
}
