import qrcode from 'qrcode-generator';

/** Schwarze Felder des QR-Codes, zeilenweise. Fehlerkorrektur M verträgt etwas Schmutz. */
export function qrModules(text: string): boolean[][] {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => code.isDark(row, col)));
}

/** Weißer Rand, den der Standard verlangt, in Feldern. */
export const QUIET_ZONE = 4;

/** SVG-Pfad mit einem waagerechten Strich je zusammenhängender Reihe. */
export function qrPath(modules: boolean[][]): string {
  let path = '';
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x += 1;
      const width = x - start + 1;
      path += `M${start + QUIET_ZONE} ${y + QUIET_ZONE}h${width}v1h-${width}z`;
    }
  });
  return path;
}
