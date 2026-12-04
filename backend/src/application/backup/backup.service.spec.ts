import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';
import { BackupRunEntity } from '../../infrastructure/database/entities/backup-run.entity';
import { BackupService } from './backup.service';
import { executeBackup } from './backup-runner';
import { ServiceUnavailableException } from '@nestjs/common';

jest.mock('./backup-runner', () => ({
  executeBackup: jest.fn(),
}));

const mockedExecute = executeBackup as jest.MockedFunction<typeof executeBackup>;

function makeService(locked = true) {
  const query = jest.fn(async (sql: string) => {
    if (sql.includes('pg_try_advisory_lock')) return [{ locked }];
    return [];
  });
  const queryRunner = { connect: jest.fn(), query, release: jest.fn() };
  const dataSource = { createQueryRunner: () => queryRunner } as unknown as DataSource;
  const repo = {
    create: jest.fn((row: Partial<BackupRunEntity>) => ({ ...row })),
    save: jest.fn(async (row: Partial<BackupRunEntity>) => ({ id: row.id ?? 'run-1', ...row })),
    find: jest.fn(async (): Promise<Array<Partial<BackupRunEntity>>> => []),
    update: jest.fn(async () => ({ affected: 0 })),
  };
  const queue = { add: jest.fn().mockResolvedValue(undefined) };
  const service = new BackupService(
    repo as unknown as Repository<BackupRunEntity>,
    dataSource,
    queue as unknown as Queue,
  );
  return { service, repo, queue, queryRunner };
}

describe('BackupService', () => {
  const previousUrl = process.env.DATABASE_URL;
  const previousDir = process.env.BACKUP_DIR;
  const previousBucket = process.env.BACKUP_S3_BUCKET;

  beforeEach(() => {
    mockedExecute.mockReset();
    process.env.DATABASE_URL = 'postgres://resale:supersecret@127.0.0.1:5432/resale_os';
    process.env.BACKUP_DIR = '/data/backups';
    delete process.env.BACKUP_S3_BUCKET;
  });

  afterAll(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousDir === undefined) delete process.env.BACKUP_DIR;
    else process.env.BACKUP_DIR = previousDir;
    if (previousBucket === undefined) delete process.env.BACKUP_S3_BUCKET;
    else process.env.BACKUP_S3_BUCKET = previousBucket;
  });

  it('records a failed run and does not throw', async () => {
    mockedExecute.mockRejectedValue(
      new Error('pg_dump failed for postgres://resale:supersecret@127.0.0.1:5432/resale_os'),
    );
    const { service } = makeService();
    const view = await service.run('schedule');
    expect(view.status).toBe('failed');
    expect(view.error).toContain('***');
    expect(view.error).not.toContain('supersecret');
  });

  it('still returns the error when saving the failure throws', async () => {
    mockedExecute.mockRejectedValue(new Error('Platte voll'));
    const { service, repo } = makeService();
    repo.save
      .mockImplementationOnce(async (row: Partial<BackupRunEntity>) => ({ id: 'run-1', ...row }))
      .mockRejectedValueOnce(new Error('db down'));
    await expect(service.run('manual')).resolves.toMatchObject({
      status: 'failed',
      error: 'Platte voll',
    });
  });

  it('records size and path when the dump succeeds', async () => {
    mockedExecute.mockResolvedValue({
      sizeBytes: 42,
      targetPath: '/data/backups/resaleos-20261204T020000Z.tar.gz',
      targetLabel: 'Ordner /data/backups',
      localPath: '/data/backups/resaleos-20261204T020000Z.tar.gz',
      warnings: ['1 Foto steht in der Datenbank, die Datei fehlt im Ordner.'],
    });
    const { service } = makeService();
    const view = await service.run('schedule');
    expect(view).toMatchObject({
      status: 'succeeded',
      sizeBytes: 42,
      targetPath: '/data/backups/resaleos-20261204T020000Z.tar.gz',
    });
  });

  it('does not start a second run while one is in progress', async () => {
    const { service, repo } = makeService(false);
    repo.find.mockResolvedValue([
      {
        id: 'running-1',
        status: 'running',
        trigger: 'schedule',
        startedAt: new Date(),
        finishedAt: null,
        sizeBytes: null,
        target: 'Ordner /data/backups',
        targetPath: null,
        error: null,
      },
    ]);
    const view = await service.run('manual');
    expect(view.id).toBe('running-1');
    expect(view.status).toBe('running');
    expect(repo.save).not.toHaveBeenCalled();
    expect(mockedExecute).not.toHaveBeenCalled();
  });

  it('returns a readable error when the status table cannot be read', async () => {
    const { service, repo } = makeService();
    repo.find.mockRejectedValue(new Error('relation backup_runs does not exist'));
    const status = await service.status();
    expect(status.readError).toBe('Die letzte Sicherung konnte nicht gelesen werden.');
    expect(status.latest).toBeNull();
    expect(status.target).toBe('Ordner /data/backups');
  });

  it('turns a Redis failure on the button into a service error', async () => {
    const { service, queue } = makeService();
    queue.add.mockRejectedValue(new Error('redis down'));
    await expect(service.enqueueManual()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
