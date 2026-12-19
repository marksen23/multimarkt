import { DataSource } from 'typeorm';
import { ItemAttributeEntity, ItemEntity, ListingTemplateEntity } from '../../infrastructure/database/entities';
import { ListingTemplateService } from './listing-template.service';

describe('ListingTemplateService', () => {
  let templates: ListingTemplateEntity[];
  let items: ItemEntity[];
  let attributes: ItemAttributeEntity[];
  let service: ListingTemplateService;

  beforeEach(() => {
    templates = [];
    items = [
      {
        id: 'item-1',
        userId: 'user-1',
        logisticsCaptured: false,
        pickupOnly: false,
        shippingPossible: false,
        logisticsBulky: false,
        weightGrams: null,
        lengthCm: null,
        widthCm: null,
        heightCm: null,
        shippingCostEur: null,
        packageSize: null,
        pickupNote: 'Nur Samstag.',
        returnPolicyText: null,
        paymentMethodNote: null,
        listingFieldsManual: ['pickupNote'],
        listingTemplateId: null,
      } as ItemEntity,
    ];
    attributes = [{ itemId: 'item-1', attributeKey: 'category', attributeValue: 'Kleidung' } as ItemAttributeEntity];
    const manager = {
      find: jest.fn(async (entity: unknown) => {
        if (entity === ListingTemplateEntity) return templates;
        return [];
      }),
      findOneBy: jest.fn(async (entity: unknown, where: Record<string, string>) => {
        if (entity === ListingTemplateEntity) {
          return templates.find((row) => row.id === where.id && row.userId === where.userId) ?? null;
        }
        if (entity === ItemEntity) {
          return items.find((row) => row.id === where.id && row.userId === where.userId) ?? null;
        }
        if (entity === ItemAttributeEntity) {
          return attributes.find((row) => row.itemId === where.itemId && row.attributeKey === where.attributeKey) ?? null;
        }
        return null;
      }),
      save: jest.fn(async (entityOrValue: unknown, maybeValue?: unknown) => {
        const value = (maybeValue ?? entityOrValue) as ListingTemplateEntity | ItemEntity;
        if ('deliveryMode' in value && 'name' in value && !('status' in value)) {
          const row = value as ListingTemplateEntity;
          if (!row.id) row.id = `tpl-${templates.length + 1}`;
          const index = templates.findIndex((item) => item.id === row.id);
          if (index >= 0) templates[index] = row;
          else templates.push(row);
          return row;
        }
        const item = value as ItemEntity;
        const index = items.findIndex((row) => row.id === item.id);
        if (index >= 0) items[index] = item;
        return item;
      }),
      remove: jest.fn(async (value: ListingTemplateEntity) => {
        templates = templates.filter((row) => row.id !== value.id);
      }),
      update: jest.fn(),
      createQueryBuilder: jest.fn(() => ({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue(undefined),
      })),
    };
    const dataSource = {
      manager,
      transaction: async (fn: (m: typeof manager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    service = new ListingTemplateService(dataSource);
  });

  it('creates, lists and updates templates', async () => {
    const created = await service.create('user-1', {
      name: 'Kleidung Abholung',
      categoryFilter: 'Kleidung',
      deliveryMode: 'pickup',
      pickupNote: 'Abholung nach Absprache.',
      paymentMethodNote: 'Bar bei Abholung',
      isDefault: true,
    });
    expect(created.name).toBe('Kleidung Abholung');
    expect(await service.list('user-1')).toHaveLength(1);

    const updated = await service.update('user-1', created.id, {
      name: 'Kleidung Standard',
      paymentMethodNote: 'PayPal Freunde',
    });
    expect(updated.name).toBe('Kleidung Standard');
    expect(updated.paymentMethodNote).toBe('PayPal Freunde');
  });

  it('suggests the category default and applies it without overwriting manual notes', async () => {
    templates.push(
      template({ id: 'global', categoryFilter: null, isDefault: true, pickupNote: 'Global' }),
      template({
        id: 'clothes',
        categoryFilter: 'Kleidung',
        isDefault: true,
        pickupNote: 'Abholung nach Absprache.',
        paymentMethodNote: 'Bar bei Abholung',
        deliveryMode: 'pickup',
      }),
    );

    const suggestion = await service.suggest('user-1', 'item-1');
    expect(suggestion.template?.id).toBe('clothes');

    const applied = await service.apply('user-1', 'item-1', 'clothes', false);
    expect(applied.skipped).toContain('pickupNote');
    expect(applied.item.pickupNote).toBe('Nur Samstag.');
    expect(applied.item.paymentMethodNote).toBe('Bar bei Abholung');
    expect(applied.item.pickupOnly).toBe(true);
    expect(applied.item.logisticsCaptured).toBe(true);
  });

  it('replaces manual notes on explicit overwrite', async () => {
    templates.push(
      template({
        id: 'clothes',
        categoryFilter: 'Kleidung',
        isDefault: true,
        pickupNote: 'Abholung nach Absprache.',
      }),
    );
    const applied = await service.apply('user-1', 'item-1', 'clothes', true);
    expect(applied.item.pickupNote).toBe('Abholung nach Absprache.');
  });
});

function template(overrides: Partial<ListingTemplateEntity>): ListingTemplateEntity {
  return {
    id: 'tpl',
    userId: 'user-1',
    name: 'Vorlage',
    categoryFilter: null,
    deliveryMode: 'both',
    weightGrams: null,
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    logisticsBulky: false,
    shippingCostEur: null,
    packageSize: null,
    pickupNote: null,
    returnPolicyText: null,
    paymentMethodNote: null,
    isDefault: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as ListingTemplateEntity;
}
