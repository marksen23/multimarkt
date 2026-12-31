import { createPortal } from 'react-dom';
import { labelSheets, type Label } from '../lib/labels';
import { qrModules, qrPath, QUIET_ZONE } from '../lib/qr';

function QrCode({ text, className }: { text: string; className?: string }) {
  const modules = qrModules(text);
  const size = modules.length + 2 * QUIET_ZONE;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label="QR-Code" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={qrPath(modules)} fill="#000" />
    </svg>
  );
}

/** Ein Etikett in Originalgröße, 70 × 37 mm. Immer schwarz auf weiß, auch im dunklen Design. */
export function LabelView({ label }: { label: Label }) {
  return (
    <div className="label-cell">
      <QrCode text={label.url} className="label-code" />
      <div className="label-text">
        <p className={label.detail === null ? 'label-title label-title-large' : 'label-title'}>{label.title}</p>
        {label.detail && <p className="label-detail">{label.detail}</p>}
      </div>
    </div>
  );
}

/** Druckbögen. Am Bildschirm unsichtbar, beim Drucken ersetzen sie die Seite. */
export function LabelSheets({ labels, used }: { labels: Label[]; used: number }) {
  return createPortal(
    <div className="label-print">
      {labelSheets(labels, used).map((sheet, index) => (
        <div key={index} className="label-sheet">
          {sheet.map((label, place) =>
            label ? <LabelView key={label.key} label={label} /> : <div key={`frei-${place}`} className="label-cell" />,
          )}
        </div>
      ))}
    </div>,
    document.body,
  );
}
