/**
 * Merkt sich nur den Ablauf des zuletzt geholten eBay-Zugangstokens.
 * Das Token selbst bleibt im Client. EbaySellClient wird mit `new`
 * gebaut und hängt nicht an Nest, deshalb eine gemeinsame Instanz.
 */
export class EbayAccessTokenClock {
  private expiresAtMs: number | null = null;

  note(expiresAtMs: number): void {
    if (!Number.isFinite(expiresAtMs)) return;
    this.expiresAtMs = expiresAtMs;
  }

  noteExpiresIn(expiresInSeconds: number, now = Date.now()): void {
    if (!Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) return;
    this.note(now + expiresInSeconds * 1000);
  }

  peek(now = Date.now()): { expiresAt: string; remainingMs: number } | null {
    if (this.expiresAtMs == null) return null;
    return {
      expiresAt: new Date(this.expiresAtMs).toISOString(),
      remainingMs: this.expiresAtMs - now,
    };
  }

  clear(): void {
    this.expiresAtMs = null;
  }
}

export const ebayAccessTokenClock = new EbayAccessTokenClock();
