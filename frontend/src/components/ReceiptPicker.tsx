import { useRef } from 'react';
import { RECEIPT_ACCEPT } from '../sales/receipt';
import { Button } from '../ui';

/** Knopf für die Dateiauswahl. Am Handy bietet er Kamera, Fotos und Dateien an. */
export function ReceiptPicker({
  label,
  loading = false,
  disabled = false,
  onPick,
}: {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={RECEIPT_ACCEPT}
        className="hidden"
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick(file);
        }}
      />
      <Button
        size="sm"
        variant="secondary"
        icon="plus"
        loading={loading}
        disabled={disabled || loading}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </Button>
    </>
  );
}
