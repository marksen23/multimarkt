const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
};

/**
 * Packt das Foto-Archiv des Servers wieder aus. Das Archiv ist unkomprimiert
 * (`buildStoreZip` im Backend), deshalb reicht es, die Einträge der Reihe nach
 * auszuschneiden. So gelten Reihenfolge, Dateinamen und gewählte Version wie
 * im ZIP, und Fotos auf einem fremden Speicher brauchen keine CORS-Freigabe.
 */
export function photosFromArchive(archive: ArrayBuffer): File[] {
  const view = new DataView(archive);
  const files: File[] = [];
  let offset = 0;
  while (offset + 30 <= archive.byteLength && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameStart = offset + 30;
    const nameEnd = nameStart + view.getUint16(offset + 26, true);
    const start = nameEnd + view.getUint16(offset + 28, true);
    if (method !== 0 || start + size > archive.byteLength) throw new Error('Das Foto-Archiv ist nicht lesbar.');
    const name = new TextDecoder().decode(new Uint8Array(archive, nameStart, nameEnd - nameStart));
    const extension = name.split('.').pop() ?? '';
    files.push(new File([archive.slice(start, start + size)], name, { type: TYPES[extension] ?? 'image/jpeg' }));
    offset = start + size;
  }
  if (files.length === 0) throw new Error('Das Foto-Archiv ist nicht lesbar.');
  return files;
}

/** Das Teilen-Menü für Dateien gibt es nur über https und nicht in jedem Browser. */
export function canSharePhotos(files: File[] = [new File(['x'], '01.jpg', { type: 'image/jpeg' })]): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files });
}

/**
 * Öffnet das Teilen-Menü. `needs-tap`: Der Browser verlangt einen frischen
 * Tipp, weil das Laden der Fotos zu lange gedauert hat.
 */
export async function sharePhotos(files: File[]): Promise<'shared' | 'cancelled' | 'needs-tap'> {
  try {
    await navigator.share({ files });
    return 'shared';
  } catch (e) {
    const name = e instanceof Error || e instanceof DOMException ? e.name : '';
    if (name === 'AbortError') return 'cancelled';
    if (name === 'NotAllowedError') return 'needs-tap';
    throw e;
  }
}
