import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RESALE_CATEGORIES } from '../../domain/category/taxonomy';
import {
  DELIVERY_MODES,
  DeliveryMode,
  ListingTemplateField,
  applyTemplateToItem,
  matchListingTemplate,
} from '../../domain/listing/listing-template';
import { ItemAttributeEntity, ItemEntity, ListingTemplateEntity } from '../../infrastructure/database/entities';

export interface ListingTemplateDraft {
  name?: string;
  categoryFilter?: string | null;
  deliveryMode?: DeliveryMode;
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
}

export interface ApplyTemplateResult {
  item: ItemEntity;
  template: ListingTemplateEntity;
  applied: ListingTemplateField[];
  skipped: ListingTemplateField[];
}

@Injectable()
export class ListingTemplateService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  list(userId: string): Promise<ListingTemplateEntity[]> {
    return this.dataSource.manager.find(ListingTemplateEntity, {
      where: { userId },
      order: { isDefault: 'DESC', name: 'ASC' },
    });
  }

  async get(userId: string, id: string): Promise<ListingTemplateEntity> {
    const template = await this.dataSource.manager.findOneBy(ListingTemplateEntity, { id, userId });
    if (!template) throw new NotFoundException(`Vorlage ${id} nicht gefunden`);
    return template;
  }

  async create(userId: string, draft: ListingTemplateDraft): Promise<ListingTemplateEntity> {
    const values = this.normalize(draft);
    return this.dataSource.transaction(async (manager) => {
      if (values.isDefault) {
        await this.clearDefault(manager, userId, values.categoryFilter);
      }
      return manager.save(ListingTemplateEntity, { userId, ...values });
    });
  }

  async update(userId: string, id: string, draft: ListingTemplateDraft): Promise<ListingTemplateEntity> {
    const existing = await this.get(userId, id);
    const values = this.normalize({ ...existing, ...draft, name: draft.name ?? existing.name });
    return this.dataSource.transaction(async (manager) => {
      if (values.isDefault) {
        await this.clearDefault(manager, userId, values.categoryFilter, id);
      }
      Object.assign(existing, values);
      return manager.save(existing);
    });
  }

  async remove(userId: string, id: string): Promise<{ id: string }> {
    const existing = await this.get(userId, id);
    await this.dataSource.manager.remove(existing);
    await this.dataSource.manager.update(ItemEntity, { listingTemplateId: id }, { listingTemplateId: null });
    return { id };
  }

  async suggest(userId: string, itemId: string): Promise<{
    category: string | null;
    template: ListingTemplateEntity | null;
    templates: ListingTemplateEntity[];
  }> {
    const item = await this.requireItem(userId, itemId);
    const category = await this.categoryOf(item.id);
    const templates = await this.list(userId);
    return { category, template: matchListingTemplate(templates, category), templates };
  }

  async apply(
    userId: string,
    itemId: string,
    templateId: string,
    overwrite = false,
  ): Promise<ApplyTemplateResult> {
    const item = await this.requireItem(userId, itemId);
    const template = await this.get(userId, templateId);
    const result = applyTemplateToItem(item, template, { overwrite });
    Object.assign(item, result.patch, { listingTemplateId: template.id });
    const saved = await this.dataSource.manager.save(item);
    return { item: saved, template, applied: result.applied, skipped: result.skipped };
  }

  async updateListingNotes(
    userId: string,
    itemId: string,
    notes: {
      pickupNote?: string | null;
      returnPolicyText?: string | null;
      paymentMethodNote?: string | null;
      shippingCostEur?: number | null;
      packageSize?: string | null;
    },
  ): Promise<ItemEntity> {
    const item = await this.requireItem(userId, itemId);
    const manual = new Set(item.listingFieldsManual ?? []);
    if (notes.pickupNote !== undefined) {
      item.pickupNote = blankToNull(notes.pickupNote);
      manual.add('pickupNote');
    }
    if (notes.returnPolicyText !== undefined) {
      item.returnPolicyText = blankToNull(notes.returnPolicyText);
      manual.add('returnPolicyText');
    }
    if (notes.paymentMethodNote !== undefined) {
      item.paymentMethodNote = blankToNull(notes.paymentMethodNote);
      manual.add('paymentMethodNote');
    }
    if (notes.shippingCostEur !== undefined) {
      item.shippingCostEur = notes.shippingCostEur;
      manual.add('shippingCostEur');
    }
    if (notes.packageSize !== undefined) {
      item.packageSize = blankToNull(notes.packageSize);
      manual.add('packageSize');
    }
    item.listingFieldsManual = [...manual];
    return this.dataSource.manager.save(item);
  }

  markLogisticsManual(item: ItemEntity): void {
    const manual = new Set(item.listingFieldsManual ?? []);
    for (const field of ['deliveryMode', 'weightGrams', 'lengthCm', 'widthCm', 'heightCm', 'logisticsBulky']) {
      manual.add(field);
    }
    item.listingFieldsManual = [...manual];
  }

  private async requireItem(userId: string, itemId: string): Promise<ItemEntity> {
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id: itemId, userId });
    if (!item) throw new NotFoundException('Den Artikel gibt es nicht mehr.');
    return item;
  }

  private async categoryOf(itemId: string): Promise<string | null> {
    const attribute = await this.dataSource.manager.findOneBy(ItemAttributeEntity, {
      itemId,
      attributeKey: 'category',
    });
    return attribute?.attributeValue ?? null;
  }

  private async clearDefault(
    manager: DataSource['manager'],
    userId: string,
    categoryFilter: string | null,
    exceptId?: string,
  ): Promise<void> {
    const qb = manager
      .createQueryBuilder()
      .update(ListingTemplateEntity)
      .set({ isDefault: false })
      .where('user_id = :userId', { userId })
      .andWhere('is_default = true');
    if (categoryFilter) qb.andWhere('category_filter = :categoryFilter', { categoryFilter });
    else qb.andWhere('category_filter IS NULL');
    if (exceptId) qb.andWhere('id <> :exceptId', { exceptId });
    await qb.execute();
  }

  private normalize(draft: ListingTemplateDraft) {
    const name = draft.name?.trim();
    if (!name) throw new BadRequestException('Die Vorlage braucht einen Namen.');
    const categoryFilter = blankToNull(draft.categoryFilter);
    if (categoryFilter && !(RESALE_CATEGORIES as readonly string[]).includes(categoryFilter)) {
      throw new BadRequestException('Unbekannte Kategorie.');
    }
    const deliveryMode = (draft.deliveryMode ?? 'both') as DeliveryMode;
    if (!(DELIVERY_MODES as readonly string[]).includes(deliveryMode)) {
      throw new BadRequestException('Lieferart muss Versand, Abholung oder beides sein.');
    }
    return {
      name,
      categoryFilter,
      deliveryMode,
      weightGrams: draft.weightGrams ?? null,
      lengthCm: draft.lengthCm ?? null,
      widthCm: draft.widthCm ?? null,
      heightCm: draft.heightCm ?? null,
      logisticsBulky: draft.logisticsBulky ?? false,
      shippingCostEur: draft.shippingCostEur ?? null,
      packageSize: blankToNull(draft.packageSize),
      pickupNote: blankToNull(draft.pickupNote),
      returnPolicyText: blankToNull(draft.returnPolicyText),
      paymentMethodNote: blankToNull(draft.paymentMethodNote),
      isDefault: Boolean(draft.isDefault),
    };
  }
}

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
