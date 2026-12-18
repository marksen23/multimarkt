import { Test } from '@nestjs/testing';
import { EBAY_FULFILLMENT_SCOPE_NOTICE } from '../../domain/ebay/fulfillment-scope';
import { EbayFulfillmentScopeError } from '../../domain/errors/ebay-fulfillment-scope.error';
import { EbayFulfillmentClient } from './ebay-fulfillment.client';

function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    text: async () => (body == null ? '' : JSON.stringify(body)),
  } as Response;
}

describe('EbayFulfillmentClient', () => {
  it('starts under Nest without a fetch provider', async () => {
    const moduleRef = await Test.createTestingModule({ providers: [EbayFulfillmentClient] }).compile();
    expect(moduleRef.get(EbayFulfillmentClient)).toBeInstanceOf(EbayFulfillmentClient);
    await moduleRef.close();
  });

  it('reads a page of orders and turns a 403 into a scope error without the token', async () => {
    const client = new EbayFulfillmentClient();
    const fetchMock = jest.fn(async (url: URL) => {
      expect(String(url)).toContain('/sell/fulfillment/v1/order');
      expect(String(url)).toContain('lastmodifieddate');
      return jsonResponse(200, {
        total: 1,
        orders: [
          {
            orderId: '12-1',
            creationDate: '2026-12-18T10:15:00.000Z',
            orderPaymentStatus: 'PAID',
            buyer: { username: 'kaeufer_de' },
            lineItems: [
              {
                lineItemId: '9',
                sku: 'sku-1',
                legacyItemId: '123',
                lineItemCost: { value: '12.00', currency: 'EUR' },
              },
            ],
          },
        ],
      });
    });
    client.bindFetch(fetchMock as unknown as typeof fetch);
    const lines = await client.listOrders({
      accessToken: 'secret-access-token',
      from: new Date('2026-12-17T00:00:00.000Z'),
      to: new Date('2026-12-18T12:00:00.000Z'),
    });
    expect(lines[0]).toMatchObject({ orderId: '12-1', sku: 'sku-1', salePriceEur: 12, payable: true });
    expect(JSON.stringify(fetchMock.mock.calls)).toContain('secret-access-token');

    client.bindFetch((async () =>
      jsonResponse(403, { errors: [{ errorId: 1100, message: 'Insufficient permissions. token secret-access-token' }] })) as typeof fetch);
    await expect(
      client.listOrders({
        accessToken: 'secret-access-token',
        from: new Date('2026-12-17T00:00:00.000Z'),
        to: new Date('2026-12-18T12:00:00.000Z'),
      }),
    ).rejects.toBeInstanceOf(EbayFulfillmentScopeError);
    expect(EBAY_FULFILLMENT_SCOPE_NOTICE).not.toContain('secret-access-token');
  });
});
