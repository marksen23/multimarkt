import { ebayTrackingNumber, readShipments } from './shipment';

describe('ebay shipment', () => {
  it('strips separators and rejects what eBay would not take', () => {
    expect(ebayTrackingNumber(' 0034 0434-16 ')).toBe('0034043416');
    expect(ebayTrackingNumber('')).toBeNull();
    expect(ebayTrackingNumber(null)).toBeNull();
    expect(ebayTrackingNumber('Päckchen!')).toBeNull();
  });

  it('reads the shipments of an order', () => {
    expect(
      readShipments({
        fulfillments: [
          { lineItems: [{ lineItemId: '9' }], shipmentTrackingNumber: '0034', shippingCarrierCode: 'DHL' },
        ],
      }),
    ).toEqual([{ lineItemIds: ['9'], trackingNumber: '0034', carrier: 'DHL' }]);
    expect(readShipments({ total: 0 })).toEqual([]);
    expect(readShipments(null)).toEqual([]);
  });
});
