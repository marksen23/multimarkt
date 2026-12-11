import { useEffect, useState, type ReactNode } from 'react';
import { systemApi } from '../api/system';
import { OpsAlertContext, type OpsAlert } from '../lib/ops-alert-context';
import { alertCount, alertLevel } from '../lib/ops-status';

export function OpsAlertProvider({ children }: { children: ReactNode }) {
  const [alert, setAlert] = useState<OpsAlert>({ count: 0, level: 'ok' });

  useEffect(() => {
    let active = true;
    const load = () => {
      systemApi
        .opsStatus()
        .then((status) => {
          if (!active) return;
          setAlert({ count: alertCount(status.warnings), level: alertLevel(status.warnings) });
        })
        .catch(() => {
          // Ein fehlgeschlagener Abruf löscht keinen schon gezeigten Hinweis.
        });
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return <OpsAlertContext.Provider value={alert}>{children}</OpsAlertContext.Provider>;
}
