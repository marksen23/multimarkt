import { describe, expect, it } from 'vitest';
import { statusMessage, userMessage } from './error-message';

// Die Texte stammen wörtlich aus dem Backend (Exceptions und DomainExceptionFilter).
describe('userMessage', () => {
  it.each([
    [500, 'An unexpected error occurred.'],
    [404, 'Item 5fc2d1e0-0000-4000-8000-000000000001 not found'],
    [404, 'The requested resource was not found.'],
    [403, 'Only a USER actor may manually report a sale'],
    [409, "Transition 'PUBLISH' is not allowed from item state 'NEW'"],
    [409, 'Item has 1 active marketplace listing(s); cannot be bundled'],
    [422, 'condition must be explicitly provided and confirmed by the user'],
    [400, 'Unsupported image type: image/gif'],
    [400, 'title must be shorter than or equal to 80 characters; property foo should not exist'],
    [401, 'Invalid bearer token'],
    [500, 'Internal server error'],
    [413, 'File too large'],
  ])('ersetzt den englischen Text bei Status %i: %s', (status, message) => {
    expect(userMessage(status, 'ERR_X', message)).toBe(statusMessage(status));
  });

  it.each([
    'Der Verkaufspreis fehlt.',
    'Portal fehlt.',
    'Artikel nicht gefunden.',
    'Unbekannte Kategorie.',
    'Reservieren geht nur, solange der Artikel zu verkaufen ist.',
    'Noch kein Verkaufspreis.',
    'Keine Fotos vorhanden für Re-Analyse',
    'Re-Analyse nur im Status REVIEW_REQUIRED möglich (aktuell: NEW)',
    'Mindestens ein Foto ist nötig.',
    'Die Fotos werden gerade analysiert. Lösche das Foto danach.',
    'Verkaufspreis und Kanal gehören zusammen.',
    'Keine Verbindung zum Server — prüfe deine Internetverbindung und versuche es erneut.',
  ])('lässt den deutschen Text stehen: %s', (message) => {
    expect(userMessage(400, 'ERR_VALIDATION', message)).toBe(message);
  });

  it('verändert Antworten von eBay nicht', () => {
    expect(userMessage(422, 'ERR_EBAY_SELL', 'Invalid category')).toBe('Invalid category');
  });

  it('kommt ohne Text aus, etwa wenn ein Proxy statt der App antwortet', () => {
    expect(userMessage(503, undefined, '')).toBe(statusMessage(503));
    expect(userMessage(503, undefined, undefined)).toBe(statusMessage(503));
  });
});
