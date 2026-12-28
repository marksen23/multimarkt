import { api } from './client';
import type { AnkaufResearchResult, AnkaufSearchProfile, AnkaufSearchSummary, AnkaufWatch, AnkaufWatchOffer } from './types';

export const ankaufApi = {
  profile: () => api.get<AnkaufSearchProfile>('/ankauf/profile'),
  updateProfile: (body: { postalCode: string; radiusKm: number }) =>
    api.patch<AnkaufSearchProfile>('/ankauf/profile', body),
  search: (keywords: string) => api.post<AnkaufResearchResult>('/ankauf/search', { keywords }),
  searches: () => api.get<AnkaufSearchSummary[]>('/ankauf/searches'),
  openSearch: (id: string) => api.get<AnkaufResearchResult>(`/ankauf/searches/${id}`),
  watches: () => api.get<AnkaufWatch[]>('/ankauf/watches'),
  createWatch: (body: { keywords: string; maxPriceEur: number; minPriceEur: number | null }) =>
    api.post<AnkaufWatch>('/ankauf/watches', body),
  removeWatch: (id: string) => api.delete<{ removed: boolean }>(`/ankauf/watches/${id}`),
  watchOffers: (id: string) => api.get<AnkaufWatchOffer[]>(`/ankauf/watches/${id}/offers`),
};
