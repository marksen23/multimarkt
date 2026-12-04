import { Job } from 'bullmq';
import { BackupProcessor } from './backup.processor';
import { BackupService } from './backup.service';

describe('BackupProcessor', () => {
  it('does not throw when the run throws', async () => {
    const backups = {
      run: jest.fn().mockRejectedValue(new Error('boom')),
    } as unknown as BackupService;
    const processor = new BackupProcessor(backups);
    const job = { name: 'run', data: { trigger: 'schedule' } } as Job<{ trigger?: string }>;
    await expect(processor.process(job)).resolves.toBeUndefined();
  });

  it('logs a failed run without throwing', async () => {
    const backups = {
      run: jest.fn().mockResolvedValue({ status: 'failed', error: 'Platte voll', targetPath: null }),
    } as unknown as BackupService;
    const processor = new BackupProcessor(backups);
    const job = { name: 'run', data: { trigger: 'manual' } } as Job<{ trigger?: string }>;
    await expect(processor.process(job)).resolves.toBeUndefined();
    expect(backups.run).toHaveBeenCalledWith('manual');
  });
});
