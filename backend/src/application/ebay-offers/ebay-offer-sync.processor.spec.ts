import { Job } from 'bullmq';
import { EbayOfferSyncProcessor } from './ebay-offer-sync.processor';
import { EbayOfferSyncService } from './ebay-offer-sync.service';

describe('EbayOfferSyncProcessor', () => {
  it('runs the tick and ignores other job names', async () => {
    const sync = { run: jest.fn().mockResolvedValue({ status: 'synced', message: '1 Angebot unverändert.' }) };
    const processor = new EbayOfferSyncProcessor(sync as unknown as EbayOfferSyncService);
    await processor.process({ name: 'tick' } as Job);
    await processor.process({ name: 'other' } as Job);
    expect(sync.run).toHaveBeenCalledTimes(1);
  });
});
