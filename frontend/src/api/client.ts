import type { ApiError } from './types';

// Doc 04 §17: Erfolgsantworten sind { data, meta }. Fehlerantworten (Doc 04
// §5, siehe DomainExceptionFilter im Backend) sind { error_code, message,
// details }. Dieser Client entpackt beides einheitlich.
const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '') + '/api';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly body: ApiError;

  constructor(status: number, body: ApiError) {
    super(body.message);
    this.status = status;
    this.body = body;
  }
}

/**
 * Text für Antworten ohne lesbare Meldung. Das passiert, wenn nicht die App
 * antwortet, sondern der Proxy davor (Neustart, Zeitüberschreitung): Der
 * Browser liefert dann nur englische Statusworte wie „Bad Gateway“.
 */
export function fallbackMessage(status: number): string {
  if (status >= 500) return 'Der Server hat gerade ein Problem. Versuch es gleich noch einmal.';
  if (status === 404) return 'Das gibt es nicht mehr.';
  if (status === 401) return 'Der Zugang ist abgelaufen. Melde dich neu an.';
  if (status === 413) return 'Die Datei ist zu groß.';
  return `Das hat nicht geklappt (Fehler ${status}).`;
}

export function toApiError(status: number, body: unknown): ApiError {
  const given = body && typeof body === 'object' ? (body as Partial<ApiError>) : {};
  return {
    error_code: typeof given.error_code === 'string' ? given.error_code : 'ERR_UNKNOWN',
    message: typeof given.message === 'string' && given.message ? given.message : fallbackMessage(status),
    details: given.details ?? {},
  };
}

function authHeader(): Record<string, string> {
  const token = localStorage.getItem('resale_os_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// `fetch()` selbst wirft (statt eine Response zurückzugeben), wenn gar keine
// Verbindung zustande kam (offline, DNS-Fehler, Server down) — ohne diesen
// Wrapper landete das als "Unbekannter Fehler" überall im UI, obwohl es sich
// klar von einem 4xx/5xx unterscheiden lässt. Einmal hier abgefangen, zeigen
// alle bestehenden `e instanceof ApiRequestError ? e.body.message : …`-Stellen
// automatisch eine sinnvolle Meldung statt des generischen Fallbacks.
async function safeFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiRequestError(0, {
      error_code: 'ERR_NETWORK',
      message: 'Keine Verbindung zum Server — prüfe deine Internetverbindung und versuche es erneut.',
      details: {},
    });
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await safeFetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeader(),
      ...init?.headers,
    },
  });

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiRequestError(response.status, toApiError(response.status, body));
  }

  return (body?.data ?? body) as T;
}

// `fetch()` kann keinen Upload-Fortschritt melden (nur Download-Streaming) —
// für Foto-Uploads (oft mehrere MB über Mobilfunk) nutzt dieser Client daher
// gezielt `XMLHttpRequest`, dessen `upload.onprogress` das einzige
// Browser-Standard-API dafür ist. `onProgress` ist optional, damit
// Aufrufer, denen der Fortschritt egal ist, nichts extra tun müssen.
function requestFormWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (fraction: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE_URL}${path}`);
    for (const [key, value] of Object.entries(authHeader())) {
      xhr.setRequestHeader(key, value);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(event.loaded / event.total);
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiRequestError(0, {
          error_code: 'ERR_NETWORK',
          message: 'Keine Verbindung zum Server — prüfe deine Internetverbindung und versuche es erneut.',
          details: {},
        }),
      );
    };

    xhr.onload = () => {
      const body = (() => {
        try {
          return JSON.parse(xhr.responseText);
        } catch {
          return null;
        }
      })();

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiRequestError(xhr.status, toApiError(xhr.status, body)));
        return;
      }
      resolve((body?.data ?? body) as T);
    };

    xhr.send(formData);
  });
}

async function requestDownload(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const response = await safeFetch(`${BASE_URL}${path}`, {
    method: 'GET',
    headers: authHeader(),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiRequestError(response.status, toApiError(response.status, body));
  }

  const header = response.headers.get('Content-Disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(header);
  return { blob: await response.blob(), filename: match?.[1] ?? null };
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  postForm: <T>(path: string, formData: FormData, onProgress?: (fraction: number) => void) =>
    requestFormWithProgress<T>(path, formData, onProgress),
  download: (path: string) => requestDownload(path),
};
