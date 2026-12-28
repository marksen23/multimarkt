/** Wie `MAX_RECEIPT_BYTES` im Server. */
const MAX_RECEIPT_BYTES = 15 * 1024 * 1024;

/** Ohne HEIC in der Liste wandelt das iPhone Fotos beim Auswählen in JPEG um. */
export const RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

export function receiptFileError(file: { size: number }): string | null {
  return file.size > MAX_RECEIPT_BYTES ? 'Die Datei ist größer als 15 MB.' : null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}
