import { api } from './client';
import type { ApplyTemplateResult, ListingTemplate, SuggestedTemplate } from './types';

export type ListingTemplateDraft = {
  name: string;
  categoryFilter?: string | null;
  deliveryMode?: ListingTemplate['deliveryMode'];
  weightGrams?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  logisticsBulky?: boolean;
  shippingCostEur?: number | null;
  packageSize?: string | null;
  pickupNote?: string | null;
  returnPolicyText?: string | null;
  paymentMethodNote?: string | null;
  isDefault?: boolean;
};

export const templatesApi = {
  list: () => api.get<ListingTemplate[]>('/listing-templates'),
  create: (body: ListingTemplateDraft) => api.post<ListingTemplate>('/listing-templates', body),
  update: (id: string, body: ListingTemplateDraft) => api.patch<ListingTemplate>(`/listing-templates/${id}`, body),
  remove: (id: string) => api.delete<{ id: string }>(`/listing-templates/${id}`),
  suggest: (itemId: string) => api.get<SuggestedTemplate>(`/items/${itemId}/suggested-template`),
  apply: (itemId: string, templateId: string, overwrite = false) =>
    api.post<ApplyTemplateResult>(`/items/${itemId}/apply-template`, { templateId, overwrite }),
};
