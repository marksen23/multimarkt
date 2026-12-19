import type { EbayLocationOption, EbayPolicyOption, EbayValueSource } from '../../api/types';
import { sourceLabel } from '../../lib/ebay-setup';
import { Field, inputClass } from '../../ui';

export function PolicySelect({
  label,
  hint,
  value,
  options,
  source,
  emptyHint,
  allowEmpty,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string | null;
  options: EbayPolicyOption[];
  source: EbayValueSource;
  emptyHint: string;
  allowEmpty?: boolean;
  onChange: (value: string | null) => void;
}) {
  const real = options.filter((option) => !option.stale);
  if (real.length === 0 && !allowEmpty) {
    return emptyHint ? <p className="text-label font-normal text-ink-muted">{emptyHint}</p> : null;
  }
  return (
    <Field label={label} hint={hint ?? sourceHint(source, real.length === 1)}>
      <select className={inputClass} value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">{allowEmpty ? 'Keine' : 'Bitte wählen'}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
            {option.localPickup ? ' · Abholung' : ''}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function LocationSelect({
  value,
  options,
  source,
  onChange,
}: {
  value: string | null;
  options: EbayLocationOption[];
  source: EbayValueSource;
  onChange: (value: string | null) => void;
}) {
  const real = options.filter((option) => !option.stale);
  if (real.length === 0) return null;
  return (
    <Field label="Standort" hint={sourceHint(source, real.length === 1)}>
      <select className={inputClass} value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">Bitte wählen</option>
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.name}
            {option.postalCode || option.city ? ` · ${[option.postalCode, option.city].filter(Boolean).join(' ')}` : ''}
          </option>
        ))}
      </select>
    </Field>
  );
}

function sourceHint(source: EbayValueSource, onlyOne: boolean): string | undefined {
  const origin = sourceLabel(source);
  if (origin && onlyOne) return `${origin}. Nur diese eine Möglichkeit.`;
  if (origin) return origin;
  if (onlyOne) return 'Nur diese eine Möglichkeit.';
  return undefined;
}
