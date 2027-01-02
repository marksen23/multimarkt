import { describe, expect, it } from 'vitest';
import { fallbackMessage, toApiError } from './client';

describe('toApiError', () => {
  it('behält die Meldung des Servers', () => {
    const body = { error_code: 'ERR_CONFLICT', message: 'Ein Foto muss bleiben.', details: { a: 1 } };
    expect(toApiError(409, body)).toEqual(body);
  });

  it('nimmt bei einer Antwort ohne Meldung einen deutschen Text statt des Statusworts', () => {
    expect(toApiError(502, null).message).toBe(fallbackMessage(502));
    expect(toApiError(502, null).error_code).toBe('ERR_UNKNOWN');
    expect(toApiError(500, { message: '' }).message).toBe(fallbackMessage(500));
    expect(toApiError(404, 'Not Found').message).toBe('Das gibt es nicht mehr.');
  });

  it('unterscheidet Serverfehler von fehlenden Dingen', () => {
    expect(fallbackMessage(503)).not.toBe(fallbackMessage(404));
    expect(fallbackMessage(418)).toContain('418');
  });
});
