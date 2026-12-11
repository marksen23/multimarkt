import { describe, expect, it } from 'vitest';
import { alertCount, alertLabel, alertLevel, formatBytes, formatOpsTime, formatRemaining, opsHeadline } from './ops-status';

describe('ops status display', () => {
  it('counts only warn and error for the navigation dot', () => {
    const warnings = [
      { severity: 'info' as const },
      { severity: 'warn' as const },
      { severity: 'error' as const },
      { severity: 'info' as const },
    ];
    expect(alertCount(warnings)).toBe(2);
    expect(alertLevel(warnings)).toBe('error');
    expect(alertLevel([{ severity: 'warn' }])).toBe('warn');
    expect(alertLevel([{ severity: 'info' }])).toBe('ok');
    expect(alertCount([])).toBe(0);
  });

  it('names the badge in German', () => {
    expect(alertLabel(1, 'error')).toBe('1 Problem im Betrieb');
    expect(alertLabel(2, 'error')).toBe('2 Probleme im Betrieb');
    expect(alertLabel(1, 'warn')).toBe('1 Hinweis im Betrieb');
    expect(alertLabel(3, 'warn')).toBe('3 Hinweise im Betrieb');
    expect(opsHeadline('ok')).toBe('In Ordnung');
  });

  it('formats remaining token time and disk space', () => {
    expect(formatRemaining(null)).toBe('kein Datum');
    expect(formatRemaining(0)).toBe('abgelaufen');
    expect(formatRemaining(-1000)).toBe('abgelaufen');
    expect(formatRemaining(10 * 24 * 60 * 60 * 1000)).toBe('noch 10 Tage');
    expect(formatRemaining(90 * 60 * 1000)).toBe('noch 2 Stunden');
    expect(formatBytes(4 * 1024 * 1024 * 1024)).toBe('4,0 GB');
    expect(formatBytes(null)).toBe('—');
  });

  it('prints Berlin time and a blank when the job has never run', () => {
    expect(formatOpsTime(null)).toBe('noch keiner');
    expect(formatOpsTime('not-a-date')).toBe('noch keiner');
    expect(formatOpsTime('2026-06-15T12:00:00.000Z')).toContain('14:00');
  });
});
