import { Job } from 'bullmq';
import { ProductAnalysisJob } from './product-analysis-queue.service';
import { ProductAnalysisProcessor } from './product-analysis.processor';
import { ProductAnalysisQueueService } from './product-analysis-queue.service';

function job(attemptsMade: number, attempts = 3): Job<ProductAnalysisJob> {
  return {
    data: { itemId: 'item-1', hint: null },
    attemptsMade,
    opts: { attempts },
  } as Job<ProductAnalysisJob>;
}

describe('ProductAnalysisProcessor', () => {
  const analysisQueue = {
    runJob: jest.fn(),
    markFailed: jest.fn(),
    markRetry: jest.fn(),
  };
  const processor = new ProductAnalysisProcessor(analysisQueue as unknown as ProductAnalysisQueueService);

  beforeEach(() => {
    analysisQueue.runJob.mockReset();
    analysisQueue.markFailed.mockReset();
    analysisQueue.markRetry.mockReset();
  });

  it('retries without marking failed while attempts remain', async () => {
    analysisQueue.runJob.mockRejectedValue(new Error('timeout'));
    await expect(processor.process(job(1))).rejects.toThrow('timeout');
    expect(analysisQueue.markRetry).toHaveBeenCalledWith('item-1');
    expect(analysisQueue.markFailed).not.toHaveBeenCalled();
  });

  it('records the failure on the last attempt and keeps the item', async () => {
    analysisQueue.runJob.mockRejectedValue(new Error('timeout'));
    await expect(processor.process(job(3))).rejects.toThrow('timeout');
    expect(analysisQueue.markFailed).toHaveBeenCalledWith('item-1', 'timeout');
  });
});
