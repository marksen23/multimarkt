import { api } from './client';
import type { ReviewQueue, Worklist } from './types';

export const worklistApi = {
  get: () => api.get<Worklist>('/worklist'),
  review: () => api.get<ReviewQueue>('/worklist/review'),
};
