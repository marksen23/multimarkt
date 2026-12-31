// Läuft in der App vor jeder Multimarkt-Seite, und nur auf der eingerichteten
// Adresse. Ergänzt, was die Android-WebView von sich aus nicht kann: Dateien
// teilen, erzeugte Dateien speichern und Fotos aus anderen Apps annehmen.
(() => {
  const app = window.MultimarktApp;
  if (!app || window !== window.top) return;

  const send = (message) => app.postMessage(JSON.stringify(message));

  const toBase64 = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(blob.size === 0 ? '' : reader.result.slice(reader.result.indexOf(',') + 1));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

  // --- Teilen -------------------------------------------------------------
  const openShares = new Map();
  let shareCount = 0;

  const canShare = (data) => Boolean(data && (data.files?.length || data.text || data.url || data.title));
  const share = async (data) => {
    if (!canShare(data)) throw new TypeError('Nichts zum Teilen.');
    const batch = `${Date.now()}-${(shareCount += 1)}`;
    const files = Array.from(data.files ?? []);
    for (const file of files) {
      send({ type: 'share-file', batch, name: file.name, data: await toBase64(file) });
    }
    const done = new Promise((resolve, reject) => openShares.set(batch, { resolve, reject }));
    send({
      type: 'share',
      batch,
      mime: files[0]?.type || 'text/plain',
      title: data.title ?? '',
      text: [data.text, data.url].filter(Boolean).join('\n'),
    });
    return done;
  };
  Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true });
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });

  // --- Speichern ----------------------------------------------------------
  const isGeneratedFile = (link) => link.hasAttribute('download') && link.href.startsWith('blob:');
  // Die Seite gibt die Adresse oft gleich nach dem Klick frei. Deshalb merkt sich
  // die Brücke die Datei dahinter, statt sie über die Adresse nachzuladen.
  const blobs = new Map();
  const createObjectURL = URL.createObjectURL.bind(URL);
  const revokeObjectURL = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (source) => {
    const url = createObjectURL(source);
    if (source instanceof Blob) blobs.set(url, source);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    blobs.delete(url);
    revokeObjectURL(url);
  };

  const save = async (link) => {
    const name = link.download || 'datei';
    const blob = blobs.get(link.href);
    try {
      send({ type: 'save', name, mime: blob.type, data: await toBase64(blob) });
    } catch {
      send({ type: 'save-failed', name });
    }
  };
  window.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || !isGeneratedFile(link)) return;
      event.preventDefault();
      void save(link);
    },
    true,
  );

  // --- Fotos aus anderen Apps ----------------------------------------------
  let incoming = [];
  let waiting = null;

  const placePhotos = () => {
    if (incoming.length === 0 || location.pathname !== '/new') return false;
    const input = document.querySelector('input[type="file"][multiple]');
    if (!input) return false;
    const transfer = new DataTransfer();
    incoming.forEach((file) => transfer.items.add(file));
    const count = incoming.length;
    incoming = [];
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    send({ type: 'photos-taken', count });
    return true;
  };

  // Das Formular erscheint erst nach der Anmeldung, deshalb wird gewartet.
  const placeWhenReady = () => {
    if (placePhotos() || waiting) return;
    waiting = new MutationObserver(() => {
      if (!placePhotos()) return;
      waiting.disconnect();
      waiting = null;
    });
    waiting.observe(document, { childList: true, subtree: true });
  };

  app.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'photo') {
      const bytes = Uint8Array.from(atob(message.data), (char) => char.charCodeAt(0));
      incoming.push(new File([bytes], message.name, { type: message.mime }));
    } else if (message.type === 'photos-sent') {
      placeWhenReady();
    } else if (message.type === 'share-opened') {
      openShares.get(message.batch)?.resolve();
      openShares.delete(message.batch);
    } else if (message.type === 'share-failed') {
      openShares.get(message.batch)?.reject(new Error('Teilen ist fehlgeschlagen.'));
      openShares.delete(message.batch);
    }
  });

  // --- Farbe hinter Status- und Navigationsleiste ---------------------------
  let lastColor = '';
  const reportColor = () => {
    if (!document.body) return;
    const color = getComputedStyle(document.body).backgroundColor;
    const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
    if (!rgb || color === lastColor) return;
    lastColor = color;
    send({ type: 'color', red: Number(rgb[1]), green: Number(rgb[2]), blue: Number(rgb[3]) });
  };
  document.addEventListener('DOMContentLoaded', () => {
    reportColor();
    new MutationObserver(reportColor).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  });
  window.addEventListener('load', reportColor);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => requestAnimationFrame(reportColor));

  send({ type: 'ready' });
})();
