import { describe, expect, it } from 'vitest';
import { ITEM_DB, RECIPES, getEnchantedRecipeIngredients, searchItems } from '../catalog';

describe('catalog core', () => {
  it('loads full items and recipes datasets', () => {
    expect(ITEM_DB.length).toBeGreaterThan(2500);
    expect(Object.keys(RECIPES).length).toBeGreaterThan(1300);
  });

  it('deduplicates search results by name and tier', () => {
    const bags = searchItems('bag', '8', 24);
    const keys = bags.map((b) => `${b.en}|${b.tier}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('upgrades refined ingredients for enchanted crafting while keeping artifacts base', () => {
    const bloodletter = RECIPES['T6_MAIN_RAPIER_MORGANA'];
    const ench1 = getEnchantedRecipeIngredients(bloodletter, 1);
    expect(ench1.some((i) => i.id.includes('_LEVEL1@1'))).toBe(true);
    expect(ench1.some((i) => i.id.includes('ARTEFACT') && !i.id.includes('@1'))).toBe(true);
  });
});
