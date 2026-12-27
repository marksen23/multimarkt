import { api } from './client';

export type PushResult = 'delivered' | 'gone' | 'failed';

export const pushApi = {
  key: () => api.get<{ publicKey: string }>('/push/key'),
  subscribe: (body: PushSubscriptionJSON) =>
    api.post<{ active: boolean }>('/push/subscriptions', { endpoint: body.endpoint, keys: body.keys }),
  unsubscribe: (endpoint: string) => api.post<{ active: boolean }>('/push/subscriptions/remove', { endpoint }),
  test: (endpoint: string) => api.post<{ result: PushResult }>('/push/test', { endpoint }),
};
