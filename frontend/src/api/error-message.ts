/**
 * Fehlertexte für die Oberfläche.
 *
 * Das Backend schickt für Dinge, die der Nutzer selbst beheben kann, deutsche
 * Sätze. Technische Fälle (Validierung, State-Guard, unerwartete Fehler) kommen
 * englisch an. Die ersetzt diese Datei durch einen Satz zum HTTP-Status.
 */

const ENGLISH =
  /\b(?:the|an|is|are|not|must|should|cannot|can|only|no|found|required|requires|unsupported|invalid|missing|unknown|unexpected|error|failed|occurred|exceeded|large)\b/i;
const GERMAN = /[äöüß„“]|\b(?:der|die|das|den|dem|ein|eine|einen|ist|nicht|noch|kein|keine|und|zu|geht|fehlt)\b/i;

export function statusMessage(status: number): string {
  if (status === 401) return 'Der Zugriffstoken gilt nicht mehr. Melde dich ab und neu an.';
  if (status === 403) return 'Diese Aktion ist nicht erlaubt.';
  if (status === 404) return 'Das wurde nicht gefunden. Vielleicht ist es schon gelöscht.';
  if (status === 409) return 'Das geht im aktuellen Zustand nicht. Lade die Seite neu und versuche es noch einmal.';
  if (status === 413) return 'Die Datei ist zu groß.';
  if (status === 429) return 'Das waren zu viele Anfragen. Warte kurz und versuche es noch einmal.';
  if (status >= 500) return 'Der Server hat gerade ein Problem. Versuche es gleich noch einmal.';
  return 'Der Server hat die Eingabe nicht angenommen. Prüfe deine Angaben.';
}

export function userMessage(status: number, errorCode: string | undefined, message: unknown): string {
  if (typeof message !== 'string' || message.trim() === '') return statusMessage(status);
  // Eine Antwort von eBay bleibt, wie sie ist: Ihr Wortlaut ist die einzige Spur zur Ursache.
  if (errorCode === 'ERR_EBAY_SELL') return message;
  return ENGLISH.test(message) && !GERMAN.test(message) ? statusMessage(status) : message;
}
