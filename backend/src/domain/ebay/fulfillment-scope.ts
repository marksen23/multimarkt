/** Read-only Bestellabruf. Steht zusätzlich in der Anmelde-URL, nicht im Refresh der Angebote. */
export const EBAY_FULFILLMENT_SCOPE = 'https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly';

/** Schreibrecht für die Sendungsnummer. Nur dafür, der Bestellabruf bleibt beim Leserecht. */
export const EBAY_SHIPPING_SCOPE = 'https://api.ebay.com/oauth/api_scope/sell.fulfillment';

export const EBAY_SHIPPING_SCOPE_NOTICE =
  'Die App darf den Versand noch nicht an eBay melden. In der Einrichtung einmal neu verbinden, dann geht es.';

export const EBAY_FULFILLMENT_SCOPE_NOTICE =
  'eBay-Bestellungen können noch nicht gelesen werden. In der Einrichtung einmal neu verbinden, damit der Bestellabruf freigeschaltet wird.';

export type FulfillmentScopeState = 'granted' | 'missing' | 'unknown';

export function grantsScope(grantedScopes: string | null | undefined, scope: string): boolean {
  return (grantedScopes ?? '').split(/\s+/).includes(scope);
}

export function fulfillmentScopeFromGrants(grantedScopes: string | null | undefined): FulfillmentScopeState {
  if (grantedScopes == null) return 'unknown';
  const scopes = grantedScopes.split(/\s+/).filter((scope) => scope.length > 0);
  if (scopes.length === 0) return 'unknown';
  return scopes.includes(EBAY_FULFILLMENT_SCOPE) ? 'granted' : 'missing';
}

/**
 * Gespeicherter Stand schlägt die Scope-Liste. Ein Konto, das die App
 * verbunden hat, bevor der Bestellabruf angefragt wurde, hat keine Liste
 * und gilt als fehlend, ohne eBay dafür anzufragen. Ein Token nur aus der
 * Umgebung bleibt unbekannt, bis ein Abruf es klärt.
 */
export function resolveFulfillmentScope(input: {
  fulfillmentScope: string | null | undefined;
  grantedScopes: string | null | undefined;
  connectionSource: 'database' | 'environment' | null;
}): FulfillmentScopeState {
  if (input.fulfillmentScope === 'granted' || input.fulfillmentScope === 'missing') {
    return input.fulfillmentScope;
  }
  const fromGrants = fulfillmentScopeFromGrants(input.grantedScopes);
  if (fromGrants !== 'unknown') return fromGrants;
  if (input.connectionSource === 'database') return 'missing';
  return 'unknown';
}

/** 403 vom Fulfillment-API oder invalid_scope beim Token. Kein anderer HTTP-Fehler. */
export function isFulfillmentScopeDenial(status: number, body: unknown): boolean {
  if (status === 403) return true;
  if (!body || typeof body !== 'object') return false;
  const code = 'error' in body ? String((body as { error?: unknown }).error ?? '') : '';
  if (code === 'invalid_scope' || code === 'insufficient_scope') return true;
  const errors = (body as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) return false;
  return errors.some((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    const errorId = (entry as { errorId?: unknown }).errorId;
    const message = String((entry as { message?: unknown }).message ?? '').toLowerCase();
    if (errorId === 1100) return true;
    return message.includes('insufficient') && (message.includes('scope') || message.includes('permission'));
  });
}
