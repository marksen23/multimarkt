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

export const systemApi = {
  integrations: () => api.get<IntegrationStatus>('/system/integrations'),
  ebay: () => api.get<EbaySetupView>('/system/ebay'),
  connectEbay: () => api.post<{ authorizeUrl: string }>('/system/ebay/connect'),
  disconnectEbay: () => api.post<EbaySetupView>('/system/ebay/disconnect'),
  saveEbaySelection: (body: EbaySelection) => api.patch<EbaySetupView>('/system/ebay/selection', body),
  createEbayLocation: (body: EbayLocationInput) => api.post<EbaySetupView>('/system/ebay/location', body),
  backup: () => api.get<BackupStatus>('/system/backup'),
  startBackup: () => api.post<{ message: string }>('/system/backup', {}),
};
