import { Repository } from 'typeorm';
import { JobRunEntity } from '../../infrastructure/database/entities/job-run.entity';
import { JobRunRecorder } from './job-run.recorder';

describe('JobRunRecorder', () => {
  it('swallows a save error so the job itself can finish', async () => {
    const runs = {
      create: jest.fn((row: Partial<JobRunEntity>) => row),
      save: jest.fn().mockRejectedValue(new Error('db down')),
      find: jest.fn(),
      delete: jest.fn(),
    };
    const recorder = new JobRunRecorder(runs as unknown as Repository<JobRunEntity>);
    await expect(
      recorder.record({
        jobKey: 'price-markdown',
        status: 'failed',
        startedAt: new Date('2026-06-15T11:00:00.000Z'),
        finishedAt: new Date('2026-06-15T11:00:01.000Z'),
        error: 'kaputt',
      }),
    ).resolves.toBeUndefined();
    expect(runs.find).not.toHaveBeenCalled();
  });
});
