import { useState } from 'react';
import { Link } from 'react-router-dom';
import { clearAccessToken } from '../components/TokenGate';
import { useOpsAlert } from '../lib/ops-alert-context';
import { alertLabel } from '../lib/ops-status';
import { disablePush } from '../lib/push';
import { Card, Icon, PageHeader, type IconName } from '../ui';

const LINKS: { to: string; icon: IconName; title: string; text: string }[] = [
  { to: '/einrichtung', icon: 'key', title: 'Einrichtung', text: 'Welche Dienste eingerichtet sind und was noch fehlt' },
  { to: '/mitteilungen', icon: 'bell', title: 'Mitteilungen', text: 'Verkäufe und Störungen aufs Handy melden' },
  { to: '/vorlagen', icon: 'tag', title: 'Vorlagen', text: 'Standardwerte für Versand, Abholung, Rückgabe und Zahlung' },
  { to: '/wiedervorlage', icon: 'inbox', title: 'Wiedervorlage', text: 'Artikel, die lange online sind und nicht verkauft wurden' },
  { to: '/bundles', icon: 'package', title: 'Bundles', text: 'Mehrere Artikel als Paket verkaufen' },
  { to: '/etiketten', icon: 'qr', title: 'Etiketten', text: 'QR-Codes für Kisten und Artikel drucken' },
  { to: '/verkaeufe', icon: 'euro', title: 'Verkäufe & Gewinn', text: 'Gewinn, Ausgaben, Plattform-Zähler und CSV' },
  { to: '/sicherung', icon: 'download', title: 'Sicherung', text: 'Bestand exportieren und Fotos sichern' },
  { to: '/account', icon: 'user', title: 'Konto & Einstellungen', text: 'Statistik, Darstellung, Daten löschen' },
];

/** Ein abgemeldetes Gerät soll keine Verkäufe mehr anzeigen. Hängt das, geht die Abmeldung vor. */
async function logout(): Promise<void> {
  const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await Promise.race([disablePush().catch(() => undefined), giveUp]);
  clearAccessToken();
}

export function MehrPage() {
  const [confirmLogout, setConfirmLogout] = useState(false);
  const alert = useOpsAlert();

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <PageHeader title="Mehr" />
      <nav aria-label="Mehr">
      <Card className="divide-y divide-line overflow-hidden">
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className="flex items-center gap-3 p-4 hover:bg-surface-hover">
            <span className="w-10 h-10 rounded-control bg-surface-hover text-ink-muted flex items-center justify-center">
              <Icon name={l.icon} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-body font-semibold text-ink">
                {l.title}
                {l.to === '/einrichtung' && alert.level !== 'ok' && (
                  <span
                    className={`ml-2 inline-flex items-center h-5 px-1.5 rounded-full text-micro normal-case tracking-normal font-semibold ${
                      alert.level === 'error' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'
                    }`}
                  >
                    {alertLabel(alert.count, alert.level)}
                  </span>
                )}
              </p>
              <p className="text-label font-normal text-ink-faint">{l.text}</p>
            </div>
            <Icon name="chevronRight" className="text-ink-faint" />
          </Link>
        ))}
        <button
          type="button"
          onClick={() => {
            if (confirmLogout) void logout();
            else {
              setConfirmLogout(true);
              setTimeout(() => setConfirmLogout(false), 3000);
            }
          }}
          className={`w-full flex items-center gap-3 p-4 text-left ${
            confirmLogout ? 'bg-danger-soft text-danger' : 'text-ink-muted hover:bg-surface-hover'
          }`}
        >
          <span className="w-10 h-10 rounded-control bg-surface-hover flex items-center justify-center">
            <Icon name="logout" />
          </span>
          <span className="text-body font-semibold">{confirmLogout ? 'Wirklich abmelden? Nochmal tippen' : 'Abmelden'}</span>
        </button>
      </Card>
      </nav>
      <p className="text-label font-normal text-ink-faint text-center">Resale OS · Einzelnutzer-Modus</p>
    </div>
  );
}
