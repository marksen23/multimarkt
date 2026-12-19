import { Injectable } from '@nestjs/common';
import { AiAnalysisResult, AiVisionProvider } from '../../domain/ai/ai-vision-provider.interface';

/**
 * Deterministischer Stub nur für den Playwright-Ende-zu-Ende-Lauf.
 * Liest die Fotos nicht und ruft kein Gemini auf. Die Werte sind fest,
 * damit der Review-Schritt und der CSV-Export denselben Entwurf sehen.
 *
 * Aktiv nur bei E2E_GEMINI_STUB=true|1. Der normale Mock ohne Schlüssel
 * bleibt leer und erfindet weiterhin nichts.
 */
export const E2E_GEMINI_STUB_MODEL_ID = 'e2e-gemini-stub-v1';

export const E2E_GEMINI_STUB_TITLE = 'E2E Testjacke blau';

@Injectable()
export class E2eGeminiVisionProvider implements AiVisionProvider {
  async analyzeItem(input: { imageUrls: string[]; hint?: string | null }): Promise<AiAnalysisResult> {
    void input;
    return {
      modelId: E2E_GEMINI_STUB_MODEL_ID,
      promptVersion: '2026-12-19-e2e',
      attributes: [
        { key: 'category', value: 'Sonstiges', confidence: 0.92 },
        { key: 'categoryDetail', value: 'Testjacke', confidence: 0.9 },
        { key: 'color', value: 'blau', confidence: 0.91 },
        { key: 'brand', value: 'Testmarke', confidence: 0.88 },
        { key: 'model', value: 'E2E-1', confidence: 0.86 },
        { key: 'material', value: null, confidence: 0 },
        { key: 'condition', value: 'good', confidence: 0.9 },
        { key: 'size', value: null, confidence: 0 },
        { key: 'measurements', value: null, confidence: 0 },
        { key: 'functionChecked', value: null, confidence: 0 },
        { key: 'notable_features', value: 'Testfoto für den Ende-zu-Ende-Lauf', confidence: 0.8 },
        { key: 'visible_defects', value: null, confidence: 0 },
        { key: 'title', value: E2E_GEMINI_STUB_TITLE, confidence: 0.93 },
        {
          key: 'description',
          value: 'Deterministischer Entwurf aus dem E2E-Stub. Blaue Testjacke, Zustand gut.',
          confidence: 0.9,
        },
      ],
    };
  }
}

export function e2eGeminiStubEnabled(raw: string | undefined | null): boolean {
  const value = raw?.trim().toLowerCase();
  return value === 'true' || value === '1' || value === 'yes' || value === 'on';
}
