import type { Ref } from 'react';
import { Icon, SegmentIndicator } from '../../ui';

const CONDITION_OPTIONS = ['Neu', 'Wie neu', 'Gut', 'Gebraucht', 'Defekt'];

export function ConditionPicker({
  isConditionConfirmed,
  aiConditionMapped,
  aiUncertain,
  selectedCondition,
  onSelect,
  conditionGroup,
}: {
  isConditionConfirmed: boolean;
  aiConditionMapped: string | null;
  aiUncertain: boolean;
  selectedCondition: string | null;
  onSelect: (condition: string) => void;
  conditionGroup: Ref<HTMLDivElement>;
}) {
  return (
    <div
      className={`p-4 rounded-card border-2 ${
        isConditionConfirmed
          ? 'bg-surface border-accent/30'
          : aiConditionMapped
            ? 'bg-accent-soft/30 border-accent/40'
            : 'bg-danger/5 border-danger/30'
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <label className="block text-body font-bold text-ink">Wie ist der Zustand?</label>
          {aiConditionMapped && !isConditionConfirmed && (
            <p className={`text-label font-normal mt-0.5 ${aiUncertain ? 'text-warning' : 'text-accent'}`}>
              KI-Vorschlag: <strong>{aiConditionMapped}</strong>
              {aiUncertain ? ' — unsicher, bitte prüfen' : ' — bitte bestätigen'}
            </p>
          )}
        </div>
        {isConditionConfirmed && (
          <span className="inline-flex items-center gap-1 text-label text-accent bg-accent-soft px-2 py-0.5 rounded-full">
            <Icon name="check" size={12} strokeWidth={3} />
            Bestätigt
          </span>
        )}
      </div>
      <div ref={conditionGroup} className="relative grid grid-cols-3 gap-2" role="tablist" aria-label="Zustand auswählen">
        <SegmentIndicator className="border-accent bg-accent" />
        {CONDITION_OPTIONS.map((cond) => (
          <button
            key={cond}
            type="button"
            role="tab"
            aria-selected={selectedCondition === cond}
            onClick={() => onSelect(cond)}
            className={`tw-seg min-h-11 py-2.5 px-1 text-body rounded-control border font-bold outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              selectedCondition === cond
                ? 'border-transparent text-accent-ink'
                : cond === aiConditionMapped && !isConditionConfirmed
                  ? 'bg-accent-soft border-accent/30 text-accent'
                  : 'bg-surface border-line text-ink-muted hover:bg-surface-hover'
            }`}
          >
            <span className="tw-seg-label inline-block">{cond}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
