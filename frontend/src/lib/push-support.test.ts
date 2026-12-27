import { describe, expect, it } from 'vitest';
import { isIos, keyBytes, pushSupport, sameKey } from './push-support';

const phone = { secure: true, hasPush: true, ios: false, installed: false };

describe('pushSupport', () => {
  it('erkennt, was dem Gerät fehlt', () => {
    expect(pushSupport(phone)).toBe('ready');
    expect(pushSupport({ ...phone, secure: false, hasPush: false })).toBe('insecure');
    expect(pushSupport({ ...phone, ios: true, hasPush: false })).toBe('install');
    expect(pushSupport({ ...phone, ios: true, installed: true })).toBe('ready');
    expect(pushSupport({ ...phone, ios: true, installed: true, hasPush: false })).toBe('unsupported');
  });
});

describe('isIos', () => {
  it('trennt iPad und Mac', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
  });
});

describe('sameKey', () => {
  it('vergleicht den Schlüssel der Anmeldung mit dem des Servers', () => {
    expect(sameKey(keyBytes('-_8B').buffer, '-_8B')).toBe(true);
    expect(sameKey(keyBytes('-_8C').buffer, '-_8B')).toBe(false);
    expect(sameKey(null, '-_8B')).toBe(false);
  });
});
