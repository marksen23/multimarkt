export function photoZipName(index: number, storageKey: string): string {
  const match = /\.(jpe?g|png|webp|heic)$/i.exec(storageKey);
  const extension = match?.[1].toLowerCase() === 'jpeg' ? 'jpg' : (match?.[1].toLowerCase() ?? 'jpg');
  return `${String(index + 1).padStart(2, '0')}.${extension}`;
}
