/**
 * Der Bestellabruf fehlt am Token. Das ist kein kaputtes Konto:
 * Angebote und Richtlinien bleiben erreichbar, der Job fragt nicht weiter.
 */
export class EbayFulfillmentScopeError extends Error {
  constructor() {
    super('eBay hat den Bestellabruf nicht erlaubt.');
    this.name = 'EbayFulfillmentScopeError';
  }
}
