const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  bytes: Buffer;
}

function dosTime(date: Date): { time: number; day: number } {
  const time =
    ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  const day =
    (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { time, day };
}

/** Dateinamen sind UTF-8. Ohne dieses Bit zeigen Entpacker Umlaute falsch an. */
const UTF8_NAMES = 0x0800;

/**
 * ZIP ohne Kompression (Store), Eintrag für Eintrag. So muss nie das ganze
 * Archiv im Speicher liegen. Fotos und PDFs sind schon komprimiert.
 */
export class StoreZipWriter {
  private readonly centrals: Buffer[] = [];
  private readonly time: number;
  private readonly day: number;
  private offset = 0;

  constructor(now = new Date()) {
    ({ time: this.time, day: this.day } = dosTime(now));
  }

  add(entry: ZipEntry): Buffer {
    const name = Buffer.from(entry.name, 'utf8');
    const checksum = crc32(entry.bytes);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8_NAMES, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(this.time, 10);
    local.writeUInt16LE(this.day, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(entry.bytes.length, 18);
    local.writeUInt32LE(entry.bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8_NAMES, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(this.time, 12);
    central.writeUInt16LE(this.day, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(entry.bytes.length, 20);
    central.writeUInt32LE(entry.bytes.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(this.offset, 42);
    name.copy(central, 46);

    this.centrals.push(central);
    this.offset += local.length + entry.bytes.length;
    return Buffer.concat([local, entry.bytes]);
  }

  /** Das Inhaltsverzeichnis. Fehlt es, ist das Archiv erkennbar unvollständig. */
  end(): Buffer {
    const directory = Buffer.concat(this.centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(0, 4);
    end.writeUInt16LE(0, 6);
    end.writeUInt16LE(this.centrals.length, 8);
    end.writeUInt16LE(this.centrals.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(this.offset, 16);
    end.writeUInt16LE(0, 20);
    return Buffer.concat([directory, end]);
  }
}

/** Kleines Archiv am Stück, etwa die Anzeigenfotos eines Artikels. */
export function buildStoreZip(entries: ZipEntry[], now = new Date()): Buffer {
  if (entries.length === 0) {
    throw new Error('Keine Fotos für das Archiv.');
  }
  const zip = new StoreZipWriter(now);
  return Buffer.concat([...entries.map((entry) => zip.add(entry)), zip.end()]);
}
