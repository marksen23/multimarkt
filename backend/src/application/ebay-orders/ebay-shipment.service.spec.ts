import { BadRequestException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { EbayFulfillmentClient } from '../../marketplaces/ebay/ebay-fulfillment.client';
import type { EbaySetupService } from '../ebay/ebay-setup.service';
import { EbayShipmentService } from './ebay-shipment.service';

function harness(input: { item?: object; sale?: object | null; known?: object[] } = {}) {
  const item = { status: 'SOLD', handoverStatus: 'shipped', trackingNumber: '00 34', handedOverAt: new Date('2027-01-02T10:00:00Z'), ...input.item };
  const sale =
    input.sale === null
      ? null
      : { id: 'd', ebayOrderId: '12-1', ebayLineItemId: '9', soldAt: new Date('2027-01-01T10:00:00Z'), shipmentReportedAt: null, ...input.sale };
  const manager = {
    query: async () => (sale ? [{ id: 'd' }] : []),
    findOneBy: async () => item,
    findOneOrFail: async () => sale,
    save: jest.fn(async (row: unknown) => row),
  };
  const client = { listShipments: jest.fn(async () => input.known ?? []), createShipment: jest.fn(async () => undefined) };
  const service = new EbayShipmentService(
    { prepareShippingAccess: async () => ({ accessToken: 't', environment: null }) } as unknown as EbaySetupService,
    client as unknown as EbayFulfillmentClient,
    { manager, transaction: async (fn: (m: unknown) => unknown) => fn(manager) } as unknown as DataSource,
  );
  return { service, client, manager };
}

describe('EbayShipmentService.report', () => {
  it('reports the cleaned number once and remembers it', async () => {
    const { service, client } = harness();
    await expect(service.report('u', 'i', 'DHL')).resolves.toMatchObject({ trackingNumber: '0034', carrier: 'DHL' });
    await service.report('u', 'i', 'DHL');
    expect(client.createShipment).toHaveBeenCalledTimes(1);
    expect(client.createShipment).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: '12-1', lineItemId: '9', trackingNumber: '0034', shippedAt: new Date('2027-01-02T10:00:00Z') }),
    );
  });

  it('adopts a shipment eBay already knows instead of sending a second one', async () => {
    const { service, client } = harness({ known: [{ lineItemIds: ['9'], trackingNumber: '77', carrier: 'Hermes' }] });
    await expect(service.report('u', 'i', 'DHL')).resolves.toMatchObject({ trackingNumber: '77', carrier: 'Hermes' });
    expect(client.createShipment).not.toHaveBeenCalled();
  });

  it('stays unreported when eBay refuses', async () => {
    const { service, client, manager } = harness();
    client.createShipment.mockRejectedValue(new Error('nein'));
    await expect(service.report('u', 'i', 'DHL')).rejects.toThrow('nein');
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('refuses without shipping, number or eBay order, before asking eBay', async () => {
    for (const input of [{ item: { handoverStatus: 'open' } }, { item: { trackingNumber: null } }, { sale: null }]) {
      const { service, client } = harness(input);
      await expect(service.report('u', 'i', 'DHL')).rejects.toBeInstanceOf(BadRequestException);
      expect(client.listShipments).not.toHaveBeenCalled();
    }
  });
});
