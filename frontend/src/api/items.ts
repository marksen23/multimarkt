import type { LogisticsDraft } from '../logistics/profile';
import type { SaleCloseoutDraft } from '../margin/sale-closeout';
import { api } from './client';
import type {
  CanonicalListing,
  ChannelPackage,
  DescriptionChannel,
  ListingCopyFacts,
  DescriptionSuggestion,
  Item,
  ItemAttribute,
  ItemDetail,
  ItemListEntry,
  ItemPhoto,
  ItemLifecycleState,
  ListingChannel,
  MarketplaceRecommendationResult,
  PhotoQualityReport,
  PriceResearchResult,
  SaleEvent,
  SalesGoal,
  TitleSuggestion,
} from './types';

export const itemsApi = {
  list: (status?: ItemLifecycleState) =>
    api.get<ItemListEntry[]>(status ? `/items?status=${status}` : '/items'),
  create: (title?: string, storageLocation?: string) => api.post<Item>('/items', { title, storageLocation }),
  batchCapture: (
    files: File[],
    options?: { hint?: string; title?: string; purchasePriceEur?: number | null; storageLocation?: string },
    onProgress?: (fraction: number) => void,
  ) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    if (options?.hint?.trim()) form.append('hint', options.hint.trim());
    if (options?.title?.trim()) form.append('title', options.title.trim());
    if (options?.purchasePriceEur != null) form.append('purchasePriceEur', String(options.purchasePriceEur));
    if (options?.storageLocation?.trim()) form.append('storageLocation', options.storageLocation.trim());
    return api.postForm<Item>('/items/batch-capture', form, onProgress);
  },
  retryAnalysis: (id: string) => api.post<Item>(`/items/${id}/retry-analysis`),
  updateListingNotes: (
    id: string,
    body: {
      pickupNote?: string | null;
      returnPolicyText?: string | null;
      paymentMethodNote?: string | null;
      shippingCostEur?: number | null;
      packageSize?: string | null;
    },
  ) => api.patch<Item>(`/items/${id}/listing-notes`, body),
  createFromPurchase: (body: {
    title: string;
    price: number;
    portal: string;
    date?: string;
    condition?: string | null;
    url?: string | null;
  }) => api.post<Item>('/items/from-purchase', body),
  updateStorageLocations: (itemIds: string[], storageLocation: string | null) =>
    api.patch<{ updated: number }>('/items/storage-location', { itemIds, storageLocation }),
  updateStorageLocation: (id: string, storageLocation: string | null) =>
    api.patch<Item>(`/items/${id}/storage-location`, { storageLocation }),
  updatePrivateNote: (id: string, privateNote: string | null) =>
    api.patch<Item>(`/items/${id}/private-note`, { privateNote }),
  restore: (id: string) => api.post<Item>(`/items/${id}/restore`),
  /** Neues Stück ohne Fotos, mit Titel, Merkmalen, Versandangaben und Lagerort dieses Artikels. */
  copy: (id: string) => api.post<Item>(`/items/${id}/copy`),
  reserve: (id: string, reservedFor: string, reservedUntil: string) =>
    api.patch<{ reserved: boolean }>(`/items/${id}/reservation`, { reservedFor, reservedUntil }),
  release: (id: string) => api.delete<{ reserved: boolean }>(`/items/${id}/reservation`),
  updateLogistics: (id: string, body: LogisticsDraft) =>
    api.patch<Item>(`/items/${id}/logistics`, body),
  updatePurchase: (
    id: string,
    body: {
      price?: number | null;
      portal?: string | null;
      date?: string | null;
      condition?: string | null;
      url?: string | null;
    },
  ) => api.patch<Item>(`/items/${id}/purchase`, body),
  get: (id: string) => api.get<ItemDetail>(`/items/${id}`),
  analyze: (id: string, files: File[], onProgress?: (fraction: number) => void, hint?: string) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    if (hint?.trim()) form.append('hint', hint.trim());
    return api.postForm<Item>(`/items/${id}/analyze`, form, onProgress);
  },
  priceResearch: (id: string, forceRefresh?: boolean, salesGoal?: SalesGoal) => {
    const params = new URLSearchParams();
    if (forceRefresh) params.set('forceRefresh', 'true');
    if (salesGoal) params.set('salesGoal', salesGoal);
    const query = params.toString();
    return api.get<PriceResearchResult>(`/items/${id}/price-research${query ? `?${query}` : ''}`);
  },
  photoQuality: (id: string) => api.get<PhotoQualityReport>(`/items/${id}/photo-quality`),
  addPhoto: (id: string, file: File, shot: string | null) => {
    const form = new FormData();
    form.append('files', file);
    if (shot) form.append('shot', shot);
    return api.postForm<ItemPhoto[]>(`/items/${id}/photos`, form);
  },
  assignPhotoShot: (id: string, photoId: string, shot: string | null) =>
    api.patch<ItemPhoto>(`/items/${id}/photos/${photoId}`, { shot }),
  setPhotoVersion: (id: string, photoId: string, preferEnhanced: boolean) =>
    api.patch<ItemPhoto>(`/items/${id}/photos/${photoId}`, { preferEnhanced }),
  makeCoverPhoto: (id: string, photoId: string) =>
    api.post<ItemPhoto[]>(`/items/${id}/photos/${photoId}/cover`, {}),
  reorderPhotos: (id: string, photoIds: string[]) => api.put<ItemPhoto[]>(`/items/${id}/photos/order`, { photoIds }),
  deletePhoto: (id: string, photoId: string) => api.delete<ItemPhoto[]>(`/items/${id}/photos/${photoId}`),
  generateTitle: (id: string, channel: ListingChannel) =>
    api.get<TitleSuggestion>(`/items/${id}/generate-title?channel=${channel}`),
  updateTitle: (id: string, title: string) => api.patch<Item>(`/items/${id}/title`, { title }),
  generateDescription: (id: string, salesGoal?: string, channel?: DescriptionChannel) => {
    const params = new URLSearchParams();
    if (salesGoal) params.set('salesGoal', salesGoal);
    if (channel) params.set('channel', channel);
    const query = params.toString();
    return api.get<DescriptionSuggestion>(
      `/items/${id}/generate-description${query ? `?${query}` : ''}`,
    );
  },
  listingCopy: (id: string) => api.get<ListingCopyFacts>(`/items/${id}/listing-copy`),
  photoArchive: (id: string) => api.download(`/items/${id}/photo-archive`),
  channelPackage: (id: string, salesGoal?: SalesGoal, fresh?: boolean) => {
    const params = new URLSearchParams();
    if (salesGoal) params.set('salesGoal', salesGoal);
    if (fresh) params.set('fresh', 'true');
    const query = params.toString();
    return api.get<ChannelPackage>(`/items/${id}/channel-package${query ? `?${query}` : ''}`);
  },
  saveChannelPackage: (
    id: string,
    cards: { marketplaceId: ListingChannel; title: string; descriptionText: string; suggestedPrice: number }[],
  ) => api.post<ChannelPackage>(`/items/${id}/channel-package`, { cards }),
  optimizePhoto: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.postForm<{ url: string | null }>(`/items/${id}/optimize-photo`, form);
  },
  confirmTruth: (id: string, condition: string) =>
    api.post<Item>(`/items/${id}/confirm-truth`, { condition }),
  reanalyze: (id: string, hint?: string) =>
    api.post<Item>(`/items/${id}/reanalyze`, hint?.trim() ? { hint: hint.trim() } : {}),
  uploadMorePhotos: (id: string, files: File[], onProgress?: (fraction: number) => void, hint?: string) => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    if (hint?.trim()) form.append('hint', hint.trim());
    return api.postForm<Item>(`/items/${id}/upload-more-photos`, form, onProgress);
  },
  discard: (id: string) => api.post<Item>(`/items/${id}/discard`),
  markSold: (id: string, draft?: SaleCloseoutDraft) =>
    api.post<Item>(
      `/items/${id}/mark-sold`,
      draft
        ? {
            proceedsEur: draft.proceedsEur,
            portal: draft.portal,
            feeEur: draft.feeEur,
            shippingEur: draft.shippingEur,
            paymentMethod: draft.paymentMethod,
            soldOn: draft.soldOn ?? null,
            buyer: draft.buyer ?? null,
            notes: draft.notes ?? null,
          }
        : undefined,
    ),
  confirmAttribute: (id: string, key: string, value?: string) =>
    api.post<ItemAttribute>(`/items/${id}/attributes/${key}/confirm`, { value }),
  prepareListing: (id: string, sellingPrice: number, descriptionText?: string) =>
    api.post<CanonicalListing>(`/items/${id}/prepare-listing`, {
      sellingPrice,
      descriptionText,
    }),
  bundle: (id: string, title: string, itemIds: string[]) =>
    api.post(`/items/${id}/bundle`, { title, itemIds }),
  recordSaleCloseout: (id: string, draft: SaleCloseoutDraft) =>
    api.post<Item>(`/items/${id}/sale-closeout`, draft),
  saleEvents: (id: string) => api.get<SaleEvent[]>(`/items/${id}/sale-events`),
  resolveConflict: (id: string, winningSaleEventId: string) =>
    api.post<Item>(`/items/${id}/resolve-conflict`, { winningSaleEventId }),
  marketplaceRecommendations: (id: string, salesGoal?: SalesGoal) => {
    const query = salesGoal ? `?salesGoal=${salesGoal}` : '';
    return api.get<MarketplaceRecommendationResult>(`/items/${id}/marketplace-recommendations${query}`);
  },
};
