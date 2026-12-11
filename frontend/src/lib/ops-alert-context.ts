import { createContext, useContext } from 'react';
import type { AlertLevel } from './ops-status';

export interface OpsAlert {
  count: number;
  level: AlertLevel;
}

export const OpsAlertContext = createContext<OpsAlert>({ count: 0, level: 'ok' });

export function useOpsAlert(): OpsAlert {
  return useContext(OpsAlertContext);
}
