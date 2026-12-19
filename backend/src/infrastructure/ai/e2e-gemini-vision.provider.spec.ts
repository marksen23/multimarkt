import { E2eGeminiVisionProvider, e2eGeminiStubEnabled } from './e2e-gemini-vision.provider';

describe('E2eGeminiVisionProvider', () => {
  it('returns the same draft on every call and never needs image bytes', async () => {
    const provider = new E2eGeminiVisionProvider();
    const first = await provider.analyzeItem({ imageUrls: ['/uploads/a.jpg'] });
    const second = await provider.analyzeItem({ imageUrls: [], hint: 'ignoriert' });
    expect(first).toEqual(second);
    expect(first.modelId).toBe('e2e-gemini-stub-v1');
    expect(first.attributes.find((row) => row.key === 'title')?.value).toBe('E2E Testjacke blau');
    expect(first.attributes.find((row) => row.key === 'condition')?.value).toBe('good');
    expect(first.attributes.find((row) => row.key === 'category')?.value).toBe('Sonstiges');
  });

  it('turns on only for explicit truthy flags', () => {
    expect(e2eGeminiStubEnabled(undefined)).toBe(false);
    expect(e2eGeminiStubEnabled('')).toBe(false);
    expect(e2eGeminiStubEnabled('false')).toBe(false);
    expect(e2eGeminiStubEnabled('true')).toBe(true);
    expect(e2eGeminiStubEnabled('1')).toBe(true);
    expect(e2eGeminiStubEnabled('YES')).toBe(true);
  });
});
