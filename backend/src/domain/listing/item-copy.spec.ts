import type { ItemEntity } from '../../infrastructure/database/entities';
import { copyAttributes, copyItemFields } from './item-copy';

describe('item copy', () => {
  it('takes title, place and shipping but nothing that belongs to the single piece', () => {
    const copy = copyItemFields({
      id: 'item-1',
      status: 'SOLD',
      title: 'Jacke',
      condition: 'Gut',
      storageLocation: 'Regal 2',
      purchasePriceEur: 5,
      saleProceedsEur: 25,
      saleBuyer: 'Max',
      reservedFor: 'Anna',
      trackingNumber: '0034',
      weightGrams: 800,
      logisticsCaptured: true,
    } as ItemEntity);

    expect(copy).toMatchObject({ title: 'Jacke', storageLocation: 'Regal 2', weightGrams: 800, logisticsCaptured: true });
    for (const key of ['id', 'status', 'condition', 'purchasePriceEur', 'saleProceedsEur', 'saleBuyer', 'reservedFor', 'trackingNumber']) {
      expect(copy).not.toHaveProperty(key);
    }
  });

  it('copies attributes as unconfirmed suggestions', () => {
    const rows = [
      { attributeKey: 'brand', attributeValue: 'Bosch' },
      { attributeKey: 'color', attributeValue: null },
      { attributeKey: 'condition', attributeValue: 'Gut' },
      { attributeKey: 'visible_defects', attributeValue: 'Kratzer' },
      { attributeKey: 'description', attributeValue: 'Text' },
    ];
    expect(copyAttributes(rows)).toEqual([
      { attributeKey: 'brand', attributeValue: 'Bosch', truthState: 'INFERRED', source: 'copy', confidence: 0.5 },
    ]);
  });
});
