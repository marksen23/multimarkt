import { useState } from 'react';
import { copyText } from '../../lib/clipboard';
import { Button } from '../../ui';

export function CopyDescriptionButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await copyText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Zwischenablage nicht verfügbar (z. B. ohne HTTPS) — Text bleibt im Listing sichtbar.
    }
  };
  return (
    <Button variant="secondary" block icon={copied ? 'check' : 'copy'} onClick={() => void copy()}>
      {copied ? 'Beschreibung kopiert' : 'Beschreibung kopieren'}
    </Button>
  );
}
