import { useEffect, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { pushApi } from '../api/push';
import { currentPushSupport, disablePush, enablePush, resumePush, testPush } from '../lib/push';
import type { PushSupport } from '../lib/push-support';
import { Button, Card, Notice, PageHeader } from '../ui';

const HINT: Record<Exclude<PushSupport, 'ready'>, string> = {
  insecure: 'Mitteilungen gehen nur, wenn die App über eine https-Adresse geöffnet ist.',
  install:
    'Auf dem iPhone und iPad gehen Mitteilungen nur vom Home-Bildschirm aus, ab iOS 16.4: In Safari auf Teilen tippen, „Zum Home-Bildschirm“ wählen und die App von dort öffnen.',
  unsupported: 'Dieser Browser kann keine Mitteilungen empfangen.',
};

const DENIED =
  'Mitteilungen sind für diese App gesperrt. Erlaube sie in den Einstellungen des Geräts oder Browsers und versuche es noch einmal.';

type State = 'loading' | 'off' | 'on';
type Message = { tone: 'danger' | 'info'; text: string };

export function MitteilungenPage() {
  const [support] = useState(currentPushSupport);
  const [state, setState] = useState<State>('loading');
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    if (support !== 'ready') return;
    let active = true;
    // Der Schlüssel muss vor dem Tippen da sein: Safari fragt nur direkt danach.
    pushApi
      .key()
      .then(async (key) => {
        if (active) setPublicKey(key.publicKey);
        const on = await resumePush(key.publicKey);
        if (active) setState(on ? 'on' : 'off');
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setState('off');
        setMessage({ tone: 'danger', text: errorText(caught) });
      });
    return () => {
      active = false;
    };
  }, [support]);

  async function run(work: () => Promise<Message | null>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await work());
    } catch (caught) {
      setMessage({ tone: 'danger', text: errorText(caught) });
    } finally {
      setBusy(false);
    }
  }

  const enable = (key: string) =>
    run(async () => {
      if ((await enablePush(key)) === 'denied') return { tone: 'danger', text: DENIED };
      setState('on');
      return null;
    });

  const disable = () =>
    run(async () => {
      await disablePush();
      setState('off');
      return null;
    });

  const test = () =>
    run(async () => {
      const result = await testPush();
      if (result === 'delivered') return { tone: 'info', text: 'Unterwegs. Sie sollte gleich erscheinen.' };
      if (result === 'gone') {
        await disablePush();
        setState('off');
        return { tone: 'danger', text: 'Dieses Gerät war nicht mehr angemeldet. Schalte die Mitteilungen neu ein.' };
      }
      return { tone: 'danger', text: 'Der Push-Dienst hat die Mitteilung nicht angenommen. Versuche es später noch einmal.' };
    });

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <PageHeader title="Mitteilungen" subtitle="Gilt nur für dieses Gerät." />
      <Card className="p-4 space-y-3">
        <p className="text-body text-ink-muted">Dein Gerät meldet sich bei:</p>
        <ul className="list-disc pl-5 text-body text-ink space-y-1">
          <li>einem Verkauf, den der eBay-Abgleich erkannt hat</li>
          <li>einer neuen Käuferfrage auf eBay</li>
          <li>einer fehlgeschlagenen oder überfälligen Sicherung</li>
          <li>neuen Angeboten zu deinen Suchaufträgen im Ankauf</li>
          <li>einer abgelaufenen oder ungültigen eBay-Verbindung</li>
        </ul>
        <p className="text-label font-normal text-ink-faint">
          Die App prüft alle fünf Minuten. Ist der Server aus, kann sie nichts melden.
        </p>
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {support !== 'ready' ? (
          <Notice tone="info">{HINT[support]}</Notice>
        ) : state === 'on' ? (
          <div className="space-y-2">
            <p className="text-body font-semibold text-accent">Auf diesem Gerät eingeschaltet</p>
            <Button block size="md" onClick={() => void test()} disabled={busy} loading={busy}>
              Testmitteilung senden
            </Button>
            <Button block size="md" variant="secondary" onClick={() => void disable()} disabled={busy}>
              Ausschalten
            </Button>
          </div>
        ) : (
          <Button
            block
            size="md"
            icon="bell"
            onClick={() => publicKey && void enable(publicKey)}
            disabled={busy || state === 'loading' || !publicKey}
            loading={busy || state === 'loading'}
          >
            Einschalten
          </Button>
        )}
      </Card>
    </div>
  );
}

function errorText(caught: unknown): string {
  return caught instanceof ApiRequestError
    ? caught.body.message
    : 'Das hat nicht geklappt. Prüfe die Verbindung und versuche es noch einmal.';
}
