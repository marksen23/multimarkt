import { Queue } from 'bullmq';
import { BackupSchedulerService } from './backup-scheduler.service';

function serviceWith(queue: Partial<Queue>): BackupSchedulerService {
  return new BackupSchedulerService(queue as Queue);
}

describe('BackupSchedulerService', () => {
  it('registers the nightly Berlin cron', async () => {
    const upsertJobScheduler = jest.fn().mockResolvedValue(undefined);
    const removeJobScheduler = jest.fn();
    const service = serviceWith({ upsertJobScheduler, removeJobScheduler });

    await service.register({ BACKUP_ENABLED: 'true' });

    expect(upsertJobScheduler).toHaveBeenCalledWith(
      'nightly-backup',
      { pattern: '0 3 * * *', tz: 'Europe/Berlin' },
      expect.objectContaining({ name: 'run', data: { trigger: 'schedule' } }),
    );
    expect(removeJobScheduler).not.toHaveBeenCalled();
  });

  it('uses a valid custom cron and removes the scheduler when backups are off', async () => {
    const upsertJobScheduler = jest.fn().mockResolvedValue(undefined);
    const removeJobScheduler = jest.fn().mockResolvedValue(true);
    const service = serviceWith({ upsertJobScheduler, removeJobScheduler });

    await service.register({ BACKUP_CRON: '15 4 * * *', BACKUP_TIMEZONE: 'Europe/Berlin' });
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      'nightly-backup',
      { pattern: '15 4 * * *', tz: 'Europe/Berlin' },
      expect.anything(),
    );

    upsertJobScheduler.mockClear();
    await service.register({ BACKUP_ENABLED: 'off' });
    expect(removeJobScheduler).toHaveBeenCalledWith('nightly-backup');
    expect(upsertJobScheduler).not.toHaveBeenCalled();
  });

  it('falls back to 03:00 when the cron is not five fields', async () => {
    const upsertJobScheduler = jest.fn().mockResolvedValue(undefined);
    const service = serviceWith({ upsertJobScheduler, removeJobScheduler: jest.fn() });
    await service.register({ BACKUP_CRON: 'midnight' });
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      'nightly-backup',
      { pattern: '0 3 * * *', tz: 'Europe/Berlin' },
      expect.anything(),
    );
  });

  it('does not throw when redis rejects the scheduler', async () => {
    const upsertJobScheduler = jest.fn().mockRejectedValue(new Error('redis unavailable'));
    const service = serviceWith({ upsertJobScheduler, removeJobScheduler: jest.fn() });
    await expect(service.onModuleInit()).resolves.toBeUndefined();
    await expect(service.register({})).resolves.toBeUndefined();
  });
});
