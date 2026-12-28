import { describe, expect, it } from 'vitest';
import { formatFileSize, receiptFileError } from './receipt';

describe('receipts', () => {
  it('formats sizes in German', () => {
    expect(formatFileSize(8)).toBe('1 KB');
    expect(formatFileSize(340 * 1024)).toBe('340 KB');
    expect(formatFileSize(1.25 * 1024 * 1024)).toBe('1,3 MB');
  });

  it('refuses files the server would refuse', () => {
    expect(receiptFileError({ size: 15 * 1024 * 1024 })).toBeNull();
    expect(receiptFileError({ size: 15 * 1024 * 1024 + 1 })).toMatch(/15 MB/);
  });
});
