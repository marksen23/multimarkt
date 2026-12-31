import { useState } from 'react';
import { copyText } from '../lib/clipboard';
import { Button, inputClass } from '../ui';

/** Text zum Anpassen und Kopieren. Gesendet wird nichts. */
export function CopyTextCard({
  label,
  text: initial,
  highlighted = false,
  hint,
  noun,
}: {
  label: string;
  text: string;
  highlighted?: boolean;
  hint?: string;
  /** Was kopiert wird, z. B. „Antwort“. */
  noun: string;
}) {
  const [text, setText] = useState(initial);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  const copy = async () => {
    try {
      await copyText(text);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
    window.setTimeout(() => setCopyState('idle'), 1800);
  };

  return (
    <div
      className={`bg-surface border rounded-card shadow-card p-3 space-y-2 ${highlighted ? 'border-accent' : 'border-line'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-body font-bold text-ink">{label}</h3>
        {highlighted && <span className="text-micro uppercase text-accent">Vorschlag</span>}
      </div>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={4}
        aria-label={label}
        className={`${inputClass} resize-none`}
      />
      <Button block size="md" icon={copyState === 'copied' ? 'check' : 'copy'} onClick={() => void copy()}>
        {copyState === 'copied'
          ? `${noun} kopiert`
          : copyState === 'error'
            ? 'Kopieren nicht möglich — Text markieren'
            : `${noun} kopieren`}
      </Button>
      {hint && <p className="text-label font-normal text-ink-faint text-center">{hint}</p>}
    </div>
  );
}
