import itemsRaw from '../data/items.json';
import recipesRaw from '../data/recipes.json';
import { buildAlbionItemId, isEnchantableResource } from './economy';
import type { ItemEntry, RecipeEntry, RecipeIngredient } from './types';

export const ITEM_DB: ReadonlyArray<ItemEntry> = itemsRaw as ItemEntry[];
export const RECIPES: Readonly<Record<string, RecipeEntry>> = recipesRaw as Record<string, RecipeEntry>;
export const ITEM_BY_ID = new Map<string, ItemEntry>(ITEM_DB.map((i) => [i.id, i]));

export interface CategoryDef {
  key: string;
  label: string;
  tokens?: ReadonlyArray<string>;
}

export const WEAPON_FAMILIES: ReadonlyArray<CategoryDef> = [
  { key: 'SWORD', label: 'Sword', tokens: ['SWORD', 'DUALSWORD', 'CLAYMORE', 'CLAYMORE_AVALON', 'SCIMITAR', 'DUALSCIMITAR', 'CLEAVER'] },
  { key: 'AXE', label: 'Axe', tokens: ['AXE', 'AXE_AVALON', 'DUALAXE', 'HALBERD', 'SCYTHE'] },
  { key: 'MACE', label: 'Mace', tokens: ['MACE', 'ROCKMACE', 'DUALMACE_AVALON', 'FLAIL'] },
  { key: 'HAMMER', label: 'Hammer', tokens: ['HAMMER', 'HAMMER_AVALON', 'DUALHAMMER', 'POLEHAMMER', 'RAM'] },
  { key: 'DAGGER', label: 'Dagger', tokens: ['DAGGER', 'DAGGERPAIR', 'DAGGER_KATAR_AVALON', 'CLAWPAIR', 'DUALSICKLE', 'IRONGAUNTLETS', 'RAPIER'] },
  { key: 'SPEAR', label: 'Spear', tokens: ['SPEAR', 'SPEAR_LANCE_AVALON', 'HARPOON', 'TRIDENT', 'GLAIVE'] },
  { key: 'KNUCKLES', label: 'Knuckles', tokens: ['KNUCKLES', 'KNUCKLES_AVALON', 'KNUCKLES_SET1', 'KNUCKLES_SET2', 'KNUCKLES_SET3'] },
  { key: 'QUARTER', label: 'Quarterstaff', tokens: ['QUARTERSTAFF', 'QUARTERSTAFF_AVALON', 'IRONCLADEDSTAFF', 'DOUBLEBLADEDSTAFF', 'ROCKSTAFF', 'COMBATSTAFF', 'TWINSCYTHE'] },
  { key: 'BOW', label: 'Bow', tokens: ['BOW', 'BOW_AVALON', 'WARBOW', 'LONGBOW'] },
  { key: 'CROSSBOW', label: 'Crossbow', tokens: ['CROSSBOW', '1HCROSSBOW', 'CROSSBOWLARGE', 'CROSSBOW_CANNON_AVALON', 'REPEATINGCROSSBOW', 'DUALCROSSBOW'] },
  { key: 'FIRE', label: 'Pyro', tokens: ['FIRESTAFF', 'FIRE_RINGPAIR_AVALON', 'INFERNOSTAFF'] },
  { key: 'FROST', label: 'Frost', tokens: ['FROSTSTAFF', 'FROSTSTAFF_AVALON', 'GLACIALSTAFF', 'ICEGAUNTLETS', 'ICECRYSTAL'] },
  { key: 'ARCANE', label: 'Arcane', tokens: ['ARCANESTAFF', 'ARCANE_RINGPAIR_AVALON', 'ENIGMATICORB', 'ENIGMATICSTAFF'] },
  { key: 'HOLY', label: 'Priest', tokens: ['HOLYSTAFF', 'HOLYSTAFF_AVALON', 'DIVINESTAFF'] },
  { key: 'NATURE', label: 'Nature', tokens: ['NATURESTAFF', 'NATURESTAFF_AVALON', 'WILDSTAFF'] },
  { key: 'CURSED', label: 'Warlock', tokens: ['CURSEDSTAFF', 'CURSEDSTAFF_AVALON', 'DEMONICSTAFF', 'SKULLORB'] },
];

export const ARMOR_MATERIALS: ReadonlyArray<CategoryDef> = [
  { key: 'PLATE', label: 'Plate' },
  { key: 'LEATHER', label: 'Leather' },
  { key: 'CLOTH', label: 'Cloth' },
  { key: 'GATHERER', label: 'Gatherer' },
];

export const RESOURCE_MATERIALS: ReadonlyArray<CategoryDef> = [
  { key: 'PLANKS', label: 'Planks' },
  { key: 'METALBAR', label: 'Metal Bar' },
  { key: 'LEATHER', label: 'Leather' },
  { key: 'CLOTH', label: 'Cloth' },
  { key: 'STONEBLOCK', label: 'Stone Block' },
];

export type CraftPickerMode = 'weapon-family' | 'armor-material' | 'resource-material' | 'flat';

export const CRAFT_TYPES: ReadonlyArray<{ key: string; label: string; mode: CraftPickerMode }> = [
  { key: 'WEAPON', label: 'Weapon', mode: 'weapon-family' },
  { key: 'HEAD', label: 'Head', mode: 'armor-material' },
  { key: 'ARMOR', label: 'Armor', mode: 'armor-material' },
  { key: 'SHOES', label: 'Shoes', mode: 'armor-material' },
  { key: 'OFF', label: 'Off-hand', mode: 'flat' },
  { key: 'CAPE', label: 'Cape', mode: 'flat' },
  { key: 'FOOD', label: 'Food', mode: 'flat' },
  { key: 'POTION', label: 'Potion', mode: 'flat' },
  { key: 'RESOURCE', label: 'Resource', mode: 'resource-material' },
  { key: 'BAG', label: 'Bag', mode: 'flat' },
];

export function normalizeText(s: string): string {
  return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function itemCategoryToken(id: string): string {
  const parts = id.replace(/^T\d+_/, '').split('_');
  if (parts.includes('ARTEFACT')) return 'ARTEFACT';
  if (parts[parts.length - 1] === 'BP') return 'BLUEPRINT';
  if (parts.includes('TOOL')) return 'TOOL';
  if (parts.includes('HEAD')) return 'HEAD';
  if (parts.includes('ARMOR')) return 'ARMOR';
  if (parts.includes('SHOES')) return 'SHOES';
  if (parts.includes('BAG')) return 'BAG';
  if (parts.some((t) => t.startsWith('CAPE'))) return 'CAPE';
  if (parts.includes('OFF')) return 'OFF';
  if (parts.includes('MAIN') || parts.includes('2H')) return 'WEAPON';
  if (parts.includes('MEAL')) return 'FOOD';
  if (parts.includes('POTION')) return 'POTION';
  if (parts.includes('MOUNT')) return 'MOUNT';
  return 'OTHER';
}

export function weaponFamilyToken(id: string): string {
  const parts = id.replace(/^T\d+_/, '').split('_').filter((p) => p !== 'MAIN' && p !== '2H');
  const factions = ['UNDEAD', 'MORGANA', 'KEEPER', 'HELL'];
  if (parts.length && factions.includes(parts[parts.length - 1])) parts.pop();
  return parts.join('_');
}

export function armorMaterialToken(id: string): string | null {
  const parts = id.replace(/^T\d+_/, '').split('_');
  const slotIdx = parts.findIndex((p) => p === 'HEAD' || p === 'ARMOR' || p === 'SHOES');
  return slotIdx >= 0 ? parts[slotIdx + 1] ?? null : null;
}

export function resourceMaterialToken(id: string): string {
  return id.replace(/^T\d+_/, '').split('_')[0] ?? '';
}

export function craftItemType(id: string): string | null {
  const parts = id.replace(/^T\d+_/, '').split('_');
  const head = parts[0];
  if (head === 'MAIN' || head === '2H') return 'WEAPON';
  if (head === 'CAPEITEM') return 'CAPE';
  if (head === 'BACKPACK') return 'BAG';
  if (['HEAD', 'ARMOR', 'SHOES', 'OFF', 'CAPE', 'BAG', 'POTION'].includes(head)) return head;
  if (['MEAL', 'FISHSAUCE', 'BUTTER', 'ALCOHOL', 'BREAD', 'FLOUR', 'FISHCHOPS', 'MEAT'].includes(head)) return 'FOOD';
  if (['PLANKS', 'STONEBLOCK', 'METALBAR', 'LEATHER', 'CLOTH'].includes(head)) return 'RESOURCE';
  return null;
}

export const CRAFTABLE_BY_TYPE: Map<string, ItemEntry[]> = (() => {
  const map = new Map<string, ItemEntry[]>();
  CRAFT_TYPES.forEach((t) => map.set(t.key, []));
  Object.keys(RECIPES).forEach((id) => {
    const type = craftItemType(id);
    const meta = ITEM_BY_ID.get(id);
    if (!type || !meta) return;
    map.get(type)?.push(meta);
  });
  return map;
})();

export function searchItems(query: string, tier?: string, limit = 30): ItemEntry[] {
  const q = query.trim().toLowerCase();
  const nq = normalizeText(query);
  let results = ITEM_DB;
  if (tier) results = results.filter((i) => String(i.tier) === tier);
  if (q) {
    results = results.filter(
      (i) => normalizeText(i.en).includes(nq) || i.en.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)
    );
  }
  const seen = new Set<string>();
  const unique: ItemEntry[] = [];
  for (const item of results) {
    const key = `${item.en}|${item.tier}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= limit) break;
  }
  return unique;
}

export function materialName(id: string): string {
  const base = id.replace(/_LEVEL\d+@\d+$/, '').replace(/@\d+$/, '');
  const meta = ITEM_BY_ID.get(base);
  if (!meta) return id;
  const enchMatch = id.match(/@(\d+)$/);
  return enchMatch ? `${meta.en} .${enchMatch[1]}` : meta.en;
}

/**
 * Returns ingredients for crafting an enchanted item (.1-.4):
 * Refined resource materials become `_LEVEL{N}@{N}`, while artifacts and non-resources stay base.
 */
export function getEnchantedRecipeIngredients(recipe: RecipeEntry, enchant: number): RecipeIngredient[] {
  if (enchant <= 0) return recipe.res;
  return recipe.res.map((ing) => {
    if (isEnchantableResource(ing.id)) {
      return { ...ing, id: buildAlbionItemId(ing.id, enchant) };
    }
    return ing;
  });
}
