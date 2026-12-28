import { useEffect, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { receiptsApi, type Receipt, type ReceiptOwner } from '../api/receipts';
import { formatFileSize, receiptFileError } from '../sales/receipt';
import { Icon, Notice } from '../ui';
import { ReceiptPicker } from './ReceiptPicker';
import { ReceiptViewer } from './ReceiptViewer';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.body.message : fallback;
}

function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Belege ansehen, hinzufügen und löschen. Fotos öffnen in der App, PDFs lädt der Browser herunter. */
export function ReceiptList({ owner, onChanged }: { owner: ReceiptOwner; onChanged?: () => void }) {
  const ownerKey = 'expenseId' in owner ? 'expenseId' : 'itemId';
  const ownerId = 'expenseId' in owner ? owner.expenseId : owner.itemId;
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ blob: Blob; filename: string } | null>(null);

  useEffect(() => {
    let active = true;
    receiptsApi
      .list(ownerKey === 'expenseId' ? { expenseId: ownerId } : { itemId: ownerId })
      .then((rows) => active && setReceipts(rows))
      .catch((e) => active && setError(errorMessage(e, 'Belege konnten nicht geladen werden.')));
    return () => {
      active = false;
    };
  }, [ownerKey, ownerId]);

  const run = async (key: string, fallback: string, action: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e, fallback));
    } finally {
      setBusy(null);
    }
  };

  const add = (file: File) => {
    const problem = receiptFileError(file);
    if (problem) {
      setError(problem);
      return;
    }
    void run('add', 'Der Beleg ließ sich nicht speichern.', async () => {
      const receipt = await receiptsApi.add(owner, file);
      setReceipts((rows) => [...(rows ?? []), receipt]);
      onChanged?.();
    });
  };

  const open = (receipt: Receipt) =>
    run(receipt.id, 'Der Beleg ließ sich nicht öffnen.', async () => {
      const { blob } = await receiptsApi.file(receipt.id);
      if (receipt.mimeType === 'image/jpeg') setViewing({ blob, filename: receipt.filename });
      else saveFile(blob, receipt.filename);
    });

  const remove = (receipt: Receipt) =>
    run(receipt.id, 'Der Beleg ließ sich nicht löschen.', async () => {
      await receiptsApi.remove(receipt.id);
      setReceipts((rows) => rows?.filter((row) => row.id !== receipt.id) ?? null);
      setConfirming(null);
      onChanged?.();
    });

  return (
    <div role="group" aria-label="Belege" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label text-ink-muted">Belege</span>
        <ReceiptPicker
          label="Beleg hinzufügen"
          loading={busy === 'add'}
          disabled={receipts === null || busy !== null}
          onPick={add}
        />
      </div>
      {receipts?.map((receipt) => (
        <div key={receipt.id} className="flex items-center gap-1 rounded-control border border-line pl-3 pr-1 py-1">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void open(receipt)}
            className="min-w-0 flex-1 py-1 text-left disabled:opacity-60"
          >
            <span className="block text-body text-ink truncate">{receipt.filename}</span>
            <span className="block text-label font-normal text-ink-muted">{formatFileSize(receipt.sizeBytes)}</span>
          </button>
          {confirming === receipt.id ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void remove(receipt)}
              className="shrink-0 h-10 px-3 rounded-control text-label font-semibold text-danger disabled:opacity-60"
            >
              Löschen?
            </button>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirming(receipt.id)}
              aria-label={`${receipt.filename} löschen`}
              className="shrink-0 w-10 h-10 flex items-center justify-center rounded-control text-ink-faint hover:text-danger disabled:opacity-60"
            >
              <Icon name="trash" size={18} />
            </button>
          )}
        </div>
      ))}
      {error && <Notice tone="danger">{error}</Notice>}
      {viewing && (
        <ReceiptViewer
          blob={viewing.blob}
          filename={viewing.filename}
          onSave={() => saveFile(viewing.blob, viewing.filename)}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
