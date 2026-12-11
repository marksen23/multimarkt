import { Job } from 'bullmq';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { SaleConflictEvaluationProcessor } from './sale-conflict-evaluation.processor';
import { SaleConflictSweepService } from './sale-conflict-sweep.service';
import { SaleIngestionService } from './sale-ingestion.service';
import type { SaleEvaluationJobData } from './sale-conflict-scheduler.service';

function processor(sweep: jest.Mock) {
  const runs = { record: jest.fn().mockResolvedValue(undefined) };
  const worker = new SaleConflictEvaluationProcessor(
    {} as SaleIngestionService,
    { sweep } as unknown as SaleConflictSweepService,
    runs as unknown as JobRunRecorder,
  );
  return { worker, runs };
}

describe('SaleConflictEvaluationProcessor sweep', () => {
  it('records a successful sweep', async () => {
    const { worker, runs } = processor(jest.fn().mockResolvedValue(undefined));
    await expect(worker.process({ name: 'sweep' } as Job<SaleEvaluationJobData>)).resolves.toBeUndefined();
    expect(runs.record).toHaveBeenCalledWith(
      expect.objectContaining({ jobKey: 'sale-conflict-sweep', status: 'succeeded' }),
    );
  });

  it('records a failed sweep and rethrows', async () => {
    const { worker, runs } = processor(jest.fn().mockRejectedValue(new Error('sweep kaputt')));
    await expect(worker.process({ name: 'sweep' } as Job<SaleEvaluationJobData>)).rejects.toThrow('sweep kaputt');
    expect(runs.record).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', error: 'sweep kaputt' }),
    );
  });
});
