import {
  EBAY_FULFILLMENT_SCOPE,
  EBAY_FULFILLMENT_SCOPE_NOTICE,
  fulfillmentScopeFromGrants,
  isFulfillmentScopeDenial,
  resolveFulfillmentScope,
} from './fulfillment-scope';

describe('fulfillment scope', () => {
  it('reads the scope from a stored grant list', () => {
    expect(fulfillmentScopeFromGrants(null)).toBe('unknown');
    expect(fulfillmentScopeFromGrants('   ')).toBe('unknown');
    expect(fulfillmentScopeFromGrants(`https://api.ebay.com/oauth/api_scope/sell.inventory ${EBAY_FULFILLMENT_SCOPE}`)).toBe(
      'granted',
    );
    expect(fulfillmentScopeFromGrants('https://api.ebay.com/oauth/api_scope/sell.inventory')).toBe('missing');
  });

  it('treats an old app connection without a stored list as missing, and an env token as unknown', () => {
    expect(
      resolveFulfillmentScope({ fulfillmentScope: null, grantedScopes: null, connectionSource: 'database' }),
    ).toBe('missing');
    expect(
      resolveFulfillmentScope({ fulfillmentScope: null, grantedScopes: null, connectionSource: 'environment' }),
    ).toBe('unknown');
    expect(
      resolveFulfillmentScope({ fulfillmentScope: 'granted', grantedScopes: null, connectionSource: 'database' }),
    ).toBe('granted');
    expect(
      resolveFulfillmentScope({ fulfillmentScope: 'missing', grantedScopes: EBAY_FULFILLMENT_SCOPE, connectionSource: 'database' }),
    ).toBe('missing');
    expect(EBAY_FULFILLMENT_SCOPE_NOTICE).toContain('einmal neu verbinden');
  });

  it('recognises a scope denial and leaves other errors alone', () => {
    expect(isFulfillmentScopeDenial(403, { errors: [{ errorId: 1100, message: 'Insufficient permissions to fulfill the request.' }] })).toBe(
      true,
    );
    expect(isFulfillmentScopeDenial(400, { error: 'invalid_scope', error_description: 'secret-refresh-token' })).toBe(true);
    expect(isFulfillmentScopeDenial(401, { error: 'invalid_grant' })).toBe(false);
    expect(isFulfillmentScopeDenial(500, { errors: [{ message: 'internal' }] })).toBe(false);
  });
});
