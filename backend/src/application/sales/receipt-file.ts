import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

const MAX_EDGE_PX = 2000;
const IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp']);

export interface ReceiptFile {
  filename: string;
  mimeType: 'application/pdf' | 'image/jpeg';
  content: Buffer;
}

/**
 * Entscheidet am Inhalt, nicht am gemeldeten Typ. Fotos werden zu JPEG,
 * höchstens 2000 px lang und ohne Metadaten wie den Aufnahmeort.
 */
export async function prepareReceipt(buffer: Buffer, originalName: string): Promise<ReceiptFile> {
  const name = baseName(originalName);
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return { filename: `${name}.pdf`, mimeType: 'application/pdf', content: buffer };
  }
  try {
    const image = sharp(buffer);
    const { format } = await image.metadata();
    if (!IMAGE_FORMATS.has(format)) throw new Error(`format ${format}`);
    const content = await image
      .rotate()
      .resize({ width: MAX_EDGE_PX, height: MAX_EDGE_PX, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80 })
      .toBuffer();
    return { filename: `${name}.jpg`, mimeType: 'image/jpeg', content };
  } catch {
    throw new BadRequestException('Diese Datei lässt sich nicht lesen. Belege gehen als PDF, JPG, PNG oder WebP.');
  }
}

/** Multer liefert den Dateinamen als Latin-1, Browser schicken UTF-8. */
function baseName(originalName: string): string {
  const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
  const name = decoded
    .replace(/\.[^.]*$/, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, ' ')
    .trim()
    .slice(0, 100);
  return name || 'Beleg';
}
