import { api } from './client';
import type { EbaySelection, EbaySetupView, IntegrationStatus } from './types';

export interface EbayLocationInput {
  name: string;
  street: string;
  postalCode: string;
  city: string;
}

export interface BackupRunView {
  id: string;
  status: 'running' | 'succeeded' | 'failed';
  trigger: 'schedule' | 'manual';
  startedAt: string;
  finishedAt: string | null;
  sizeBytes: number | null;
  target: string;
  targetPath: string | null;
  error: string | null;
}

export interface BackupStatus {
  enabled: boolean;
  cron: string;
  timezone: string;
  target: string;
  latest: BackupRunView | null;
  readError: string | null;
}

export type OpsSeverity = 'info' | 'warn' | 'error';

export interface OpsWarning {
  code: string;
  severity: OpsSeverity;
  message: string;
}

export interface OpsJob {
  key: string;
  label: string;
  enabled: boolean;
  intervalMs: number | null;
  nextRunAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureError: string | null;
  lastFinishedStatus: 'succeeded' | 'failed' | null;
  running: boolean;
}

export interface OpsStatus {
  checkedAt: string;
  version: string | null;
  commit: string | null;
  jobs: OpsJob[];
  ebay: {
    connected: boolean;
    source: 'database' | 'environment' | null;
    health: 'ok' | 'error' | 'unknown';
    refreshExpiresAt: string | null;
    refreshRemainingMs: number | null;
    accessExpiresAt: string | null;
    accessRemainingMs: number | null;
  };
  disks: Array<{
    id: 'backup' | 'photos';
    label: string;
    kind: 'local' | 's3' | 'none';
    path: string | null;
    freeBytes: number | null;
    totalBytes: number | null;
    note: string | null;
  }>;
  dependencies: {
    database: 'ok' | 'down' | 'unknown';
    redis: 'ok' | 'down' | 'unknown';
  };
  warnings: OpsWarning[];
}

export const systemApi = {
  integrations: () => api.get<IntegrationStatus>('/system/integrations'),
  ebay: () => api.get<EbaySetupView>('/system/ebay'),
  connectEbay: () => api.post<{ authorizeUrl: string }>('/system/ebay/connect'),
  disconnectEbay: () => api.post<EbaySetupView>('/system/ebay/disconnect'),
  saveEbaySelection: (body: EbaySelection) => api.patch<EbaySetupView>('/system/ebay/selection', body),
  createEbayLocation: (body: EbayLocationInput) => api.post<EbaySetupView>('/system/ebay/location', body),
  opsStatus: () => api.get<OpsStatus>('/system/status'),
  backup: () => api.get<BackupStatus>('/system/backup'),
  startBackup: () => api.post<{ message: string }>('/system/backup', {}),
};
