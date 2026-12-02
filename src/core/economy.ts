import type { FreshnessLevel, Lang, ROYAL_CITIES } from './types';

export type ResourceKind = 'WOOD' | 'ORE' | 'FIBER' | 'HIDE' | 'ROCK';
export type RefinedKind = 'PLANKS' | 'METALBAR' | 'CLOTH' | 'LEATHER' | 'STONEBLOCK';

export const REFINING_BONUS_CITY: Readonly<Record<ResourceKind, (typeof ROYAL_CITIES)[number]>> = {
  WOOD: 'Fort Sterling',
  HIDE: 'Martlock',
  FIBER: 'Lymhurst',
  ORE: 'Thetford',
  ROCK: 'Bridgewatch',
};

export const REFINING_PAIRS: ReadonlyArray<{
  raw: ResourceKind;
  refined: RefinedKind;
  labelTr: string;
  labelEn: string;
}> = [
  { raw: 'WOOD', refined: 'PLANKS', labelTr: 'Odun → Kalas (Wood → Planks)', labelEn: 'Wood → Planks' },
  { raw: 'ORE', refined: 'METALBAR', labelTr: 'Cevher → Metal Külçe (Ore → Metal Bar)', labelEn: 'Ore → Metal Bar' },
  { raw: 'FIBER', refined: 'CLOTH', labelTr: 'Lif → Kumaş (Fiber → Cloth)', labelEn: 'Fiber → Cloth' },
  { raw: 'HIDE', refined: 'LEATHER', labelTr: 'Deri → İşlenmiş Deri (Hide → Leather)', labelEn: 'Hide → Leather' },
  { raw: 'ROCK', refined: 'STONEBLOCK', labelTr: 'Taş → Taş Blok (Rock → Stone Block)', labelEn: 'Rock → Stone Block' },
];

export const REFINING_RECIPES: Readonly<Record<number, { raw: number; catalyst: number; focus: number }>> = {
  2: { raw: 1, catalyst: 0, focus: 18 },
  3: { raw: 2, catalyst: 1, focus: 31 },
  4: { raw: 2, catalyst: 1, focus: 54 },
  5: { raw: 3, catalyst: 1, focus: 94 },
  6: { raw: 4, catalyst: 1, focus: 164 },
  7: { raw: 5, catalyst: 1, focus: 287 },
  8: { raw: 5, catalyst: 1, focus: 503 },
};

const ENCHANTABLE_RESOURCE_RE = /^T[4-8]_(WOOD|ORE|FIBER|HIDE|ROCK|PLANKS|METALBAR|CLOTH|LEATHER|STONEBLOCK)$/;

export function isEnchantableResource(baseId: string): boolean {
  return ENCHANTABLE_RESOURCE_RE.test(baseId);
}

/**
 * Formats an Albion Online item ID with its enchantment level.
 * Resources (T4-T8 raw/refined) use `_LEVEL{N}@{N}` while equipment uses `@{N}`.
 */
export function buildAlbionItemId(baseId: string, enchant: number): string {
  const lvl = Math.max(0, Math.min(4, Math.floor(enchant || 0)));
  if (lvl <= 0) return baseId;
  if (isEnchantableResource(baseId)) {
    return `${baseId}_LEVEL${lvl}@${lvl}`;
  }
  return `${baseId}@${lvl}`;
}

export const HIDEOUT_BONUS_OPTIONS = [0, 20, 30, 40] as const;

export const REFINED_TO_RAW_MAP: Readonly<Record<string, ResourceKind>> = {
  PLANKS: 'WOOD',
  METALBAR: 'ORE',
  CLOTH: 'FIBER',
  LEATHER: 'HIDE',
  STONEBLOCK: 'ROCK',
};

/**
 * Calculates real Albion Online Resource Return Rate (%) via RRR = B / (1 + B).
 * - Base Royal City station bonus: +0.18 -> 15.25%
 * - Refining specialty city bonus: +0.40 (total 0.58 -> 36.71%)
 * - Crafting specialty city bonus: +0.15 (total 0.33 -> 24.81%)
 * - Hideout bonus (replaces city bonus): +0.20 / +0.30 / +0.40
 * - Focus bonus: +0.59
 * - Daily bonus: +0.10 or +0.20
 */
export function calcReturnRate(opts: {
  mode: 'refine' | 'craft';
  bonusCity: boolean;
  useFocus: boolean;
  dailyBonus?: number;
  hideoutBonus?: number;
}): number {
  let bonus =
    opts.hideoutBonus && opts.hideoutBonus > 0
      ? opts.hideoutBonus / 100
      : 0.18 + (opts.bonusCity ? (opts.mode === 'refine' ? 0.40 : 0.15) : 0);
  if (opts.useFocus) {
    bonus += 0.59;
  }
  if (opts.dailyBonus && opts.dailyBonus > 0) {
    bonus += opts.dailyBonus / 100;
  }
  const rrr = (bonus / (1 + bonus)) * 100;
  return Math.round(rrr * 100) / 100;
}

export function getMarketFees(premium: boolean, mode: 'order' | 'instant'): {
  salesTax: number;
  setupFee: number;
} {
  return {
    salesTax: premium ? 4 : 8,
    setupFee: mode === 'order' ? 2.5 : 0,
  };
}

/**
 * Estimates refined material Item Value (T2=4, T3=8, T4=16, T5=32, T6=64, T7=128, T8=256)
 * scaled by enchantment level (2^enchant).
 */
export function estimateRefinedItemValue(tier: number, enchant: number): number {
  const safeTier = Math.max(2, Math.min(8, tier));
  const safeEnch = Math.max(0, Math.min(4, enchant));
  return Math.pow(2, safeTier) * Math.pow(2, safeEnch);
}

export function estimateCraftItemValue(totalMaterialCount: number, tier: number, enchant: number): number {
  return Math.max(1, totalMaterialCount) * estimateRefinedItemValue(tier, enchant);
}

/**
 * Albion crafting station fee: Nutrition = ItemValue * 0.1125; Silver = Nutrition * (Rate / 100).
 */
export function calcStationFeeSilver(itemValue: number, ratePer100Nutrition: number): number {
  if (ratePer100Nutrition <= 0 || itemValue <= 0) return 0;
  return Math.round(itemValue * 0.1125 * (ratePer100Nutrition / 100));
}

export function getEnchantCurrencyCount(itemId: string): number {
  const clean = itemId.replace(/^T\d+_/, '').replace(/@\d+$/, '');
  if (clean.startsWith('2H_')) return 192;
  if (clean.startsWith('MAIN_')) return 144;
  if (clean.startsWith('ARMOR_') || clean.startsWith('BAG') || clean.startsWith('BACKPACK') || clean.startsWith('CAPE')) {
    return 96;
  }
  if (clean.startsWith('HEAD_') || clean.startsWith('SHOES_') || clean.startsWith('OFF_')) {
    return 48;
  }
  return 96;
}

export function getCraftBonusCity(
  weaponFamilyKey: string | null,
  armorMat: string | null,
  itemType: string | null
): (typeof ROYAL_CITIES)[number] | null {
  if (itemType === 'WEAPON' && weaponFamilyKey) {
    if (['AXE', 'QUARTER', 'FROST'].includes(weaponFamilyKey)) return 'Martlock';
    if (['CROSSBOW', 'DAGGER', 'CURSED'].includes(weaponFamilyKey)) return 'Bridgewatch';
    if (['SWORD', 'BOW', 'ARCANE'].includes(weaponFamilyKey)) return 'Lymhurst';
    if (['MACE', 'NATURE', 'FIRE'].includes(weaponFamilyKey)) return 'Thetford';
    if (['HAMMER', 'SPEAR', 'HOLY'].includes(weaponFamilyKey)) return 'Fort Sterling';
    if (weaponFamilyKey === 'KNUCKLES') return 'Caerleon';
  }
  if (itemType === 'OFF') return 'Martlock';
  if (itemType === 'FOOD') return 'Caerleon';
  if (itemType === 'POTION' || itemType === 'CAPE' || itemType === 'BAG') return 'Brecilien';

  if (armorMat === 'GATHERER') return 'Caerleon';
  if (itemType === 'HEAD') {
    if (armorMat === 'LEATHER') return 'Lymhurst';
    if (armorMat === 'CLOTH') return 'Thetford';
    if (armorMat === 'PLATE') return 'Fort Sterling';
  }
  if (itemType === 'ARMOR') {
    if (armorMat === 'PLATE') return 'Bridgewatch';
    if (armorMat === 'LEATHER') return 'Thetford';
    if (armorMat === 'CLOTH') return 'Fort Sterling';
  }
  if (itemType === 'SHOES') {
    if (armorMat === 'PLATE') return 'Martlock';
    if (armorMat === 'CLOTH') return 'Bridgewatch';
    if (armorMat === 'LEATHER') return 'Lymhurst';
  }
  return null;
}

const JOURNAL_CAPACITY: Readonly<Record<number, number>> = {
  4: 900,
  5: 1800,
  6: 3600,
  7: 7200,
  8: 14400,
};

const FAME_PER_RESOURCE: Readonly<Record<number, number>> = {
  4: 22.5,
  5: 90,
  6: 270,
  7: 645,
  8: 1395,
};

export interface JournalInfo {
  emptyId: string;
  fullId: string;
  kindLabelTr: string;
  kindLabelEn: string;
  fillFraction: number;
}

export function getJournalForItem(
  itemType: string | null,
  weaponFamilyKey: string | null,
  armorMat: string | null,
  tier: number,
  enchant: number,
  refinedMatCount: number
): JournalInfo | null {
  if (tier < 4 || tier > 8 || refinedMatCount <= 0) return null;
  if (!itemType || ['FOOD', 'POTION', 'RESOURCE'].includes(itemType)) return null;

  let kind: 'WARRIOR' | 'MAGE' | 'HUNTER' | 'TOOLMAKER' | null = null;
  let kindLabelTr = '';
  let kindLabelEn = '';

  if (armorMat === 'GATHERER' || itemType === 'BAG' || itemType === 'CAPE') {
    kind = 'TOOLMAKER';
    kindLabelTr = 'Tinker Günlüğü';
    kindLabelEn = 'Tinker Journal';
  } else if (
    armorMat === 'PLATE' ||
    itemType === 'OFF' ||
    (weaponFamilyKey && ['SWORD', 'AXE', 'MACE', 'HAMMER', 'CROSSBOW'].includes(weaponFamilyKey))
  ) {
    kind = 'WARRIOR';
    kindLabelTr = 'Demirci (Warrior) Günlüğü';
    kindLabelEn = 'Blacksmith Journal';
  } else if (
    armorMat === 'CLOTH' ||
    (weaponFamilyKey && ['FIRE', 'FROST', 'ARCANE', 'HOLY', 'CURSED'].includes(weaponFamilyKey))
  ) {
    kind = 'MAGE';
    kindLabelTr = 'Büyücü (Imbuer) Günlüğü';
    kindLabelEn = 'Imbuer Journal';
  } else if (
    armorMat === 'LEATHER' ||
    (weaponFamilyKey && ['BOW', 'DAGGER', 'SPEAR', 'QUARTER', 'NATURE', 'KNUCKLES'].includes(weaponFamilyKey))
  ) {
    kind = 'HUNTER';
    kindLabelTr = 'Avcı (Fletcher) Günlüğü';
    kindLabelEn = 'Fletcher Journal';
  }

  if (!kind) return null;

  const famePerItem = refinedMatCount * (FAME_PER_RESOURCE[tier] ?? 0) * Math.pow(2, Math.max(0, enchant));
  const cap = JOURNAL_CAPACITY[tier] ?? 1;
  const fillFraction = Math.min(1, famePerItem / cap);

  return {
    emptyId: `T${tier}_JOURNAL_${kind}_EMPTY`,
    fullId: `T${tier}_JOURNAL_${kind}_FULL`,
    kindLabelTr,
    kindLabelEn,
    fillFraction,
  };
}

export function ageMinutes(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const iso = dateStr.endsWith('Z') ? dateStr : `${dateStr}Z`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  if (ms < 1_000_000_000_000) return null;
  return Math.max(0, (Date.now() - ms) / 60000);
}

export function getFreshness(dateStr: string | null | undefined): FreshnessLevel {
  const mins = ageMinutes(dateStr);
  if (mins === null) return 'unknown';
  if (mins <= 60) return 'fresh';
  if (mins <= 360) return 'warn';
  return 'stale';
}

export function formatTimeAgo(dateStr: string | null | undefined, lang: Lang): string {
  const mins = ageMinutes(dateStr);
  if (mins === null) return lang === 'tr' ? 'bilinmiyor' : 'unknown';
  if (mins < 1) return lang === 'tr' ? 'az önce' : 'just now';
  if (mins < 60) {
    const m = Math.round(mins);
    return lang === 'tr' ? `${m} dk önce` : `${m}m ago`;
  }
  const hours = mins / 60;
  if (hours < 24) {
    const h = Math.round(hours);
    return lang === 'tr' ? `${h} sa önce` : `${h}h ago`;
  }
  const d = Math.round(hours / 24);
  return lang === 'tr' ? `${d} gün önce` : `${d}d ago`;
}

export function fmtSilver(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/* ---------- Salvage Math ---------- */
export const SALVAGE_MAT_RETURN_RATE = 0.20;

export function calcSalvageSilverReturn(itemValue: number): number {
  return Math.round(Math.max(0, itemValue) * 0.75);
}

/* ---------- Transmutation DP Solver ---------- */
const TRANSMUTE_TIER_UP_BASE: Readonly<Record<number, number>> = {
  5: 500,
  6: 1500,
  7: 4500,
  8: 13500,
};

const TRANSMUTE_ENCH_UP_BASE: Readonly<Record<number, Readonly<Record<number, number>>>> = {
  1: { 4: 400, 5: 1200, 6: 3600, 7: 10800, 8: 32400 },
  2: { 4: 800, 5: 2400, 6: 7200, 7: 21600, 8: 64800 },
  3: { 4: 1600, 5: 4800, 6: 14400, 7: 43200, 8: 129600 },
  4: { 4: 3200, 5: 9600, 6: 28800, 7: 86400, 8: 259200 },
};

export interface TransmuteNodeResult {
  tier: number;
  enchant: number;
  id: string;
  marketBuy: number;
  marketSell: number;
  bestCost: number;
  steps: number;
  path: string[];
  profit: number | null;
  saving: number | null;
}

export function solveTransmutationGrid(opts: {
  resource: ResourceKind;
  marketBuy: Map<string, number>;
  marketSell: Map<string, number>;
  stationRate: number;
  globalMult: number;
  sellDeductFrac: number;
}): TransmuteNodeResult[] {
  const tiers = [4, 5, 6, 7, 8];
  const enchants = opts.resource === 'ROCK' ? [0] : [0, 1, 2, 3, 4];
  const nodes = new Map<string, TransmuteNodeResult>();
  const key = (t: number, e: number) => `${t}.${e}`;

  for (const t of tiers) {
    for (const e of enchants) {
      const id = buildAlbionItemId(`T${t}_${opts.resource}`, e);
      const buy = opts.marketBuy.get(id) ?? 0;
      const sell = opts.marketSell.get(id) ?? 0;
      nodes.set(key(t, e), {
        tier: t,
        enchant: e,
        id,
        marketBuy: buy,
        marketSell: sell,
        bestCost: buy > 0 ? buy : Infinity,
        steps: 0,
        path: [`T${t}.${e}`],
        profit: null,
        saving: null,
      });
    }
  }

  for (const t of tiers) {
    for (const e of enchants) {
      const cur = nodes.get(key(t, e))!;
      const stepFee = calcStationFeeSilver(estimateRefinedItemValue(t, e), opts.stationRate);

      if (t > 4) {
        const prevT = nodes.get(key(t - 1, e));
        if (prevT && Number.isFinite(prevT.bestCost)) {
          const baseSilver = (TRANSMUTE_TIER_UP_BASE[t] ?? 0) * Math.pow(2, e);
          const cand = prevT.bestCost + baseSilver * opts.globalMult + stepFee;
          if (cand < cur.bestCost) {
            cur.bestCost = cand;
            cur.steps = prevT.steps + 1;
            cur.path = [...prevT.path, `T${t}.${e}`];
          }
        }
      }

      if (e > 0 && opts.resource !== 'ROCK') {
        const prevE = nodes.get(key(t, e - 1));
        if (prevE && Number.isFinite(prevE.bestCost)) {
          const baseSilver = TRANSMUTE_ENCH_UP_BASE[e]?.[t] ?? 0;
          const cand = prevE.bestCost + baseSilver * opts.globalMult + stepFee;
          if (cand < cur.bestCost) {
            cur.bestCost = cand;
            cur.steps = prevE.steps + 1;
            cur.path = [...prevE.path, `T${t}.${e}`];
          }
        }
      }

      if (Number.isFinite(cur.bestCost)) {
        if (cur.marketSell > 0) {
          cur.profit = cur.marketSell * (1 - opts.sellDeductFrac) - cur.bestCost;
        }
        if (cur.marketBuy > 0) {
          cur.saving = cur.marketBuy - cur.bestCost;
        }
      }
    }
  }

  return [...nodes.values()];
}

/* ---------- Laborer Journals ---------- */
export const NPC_EMPTY_JOURNAL_PRICE: Readonly<Record<number, number>> = {
  4: 2000,
  5: 4000,
  6: 8000,
  7: 16000,
  8: 32000,
};

export interface JournalLaborerConfig {
  key: string;
  labelTr: string;
  labelEn: string;
  category: 'craft' | 'gather';
  returnMats: ReadonlyArray<string>;
  baseUnitsAt100: Readonly<Record<number, number>>;
}

export const JOURNAL_LABORER_CONFIGS: ReadonlyArray<JournalLaborerConfig> = [
  {
    key: 'WARRIOR',
    labelTr: 'Demirci (Warrior)',
    labelEn: 'Blacksmith',
    category: 'craft',
    returnMats: ['METALBAR', 'LEATHER', 'PLANKS', 'CLOTH'],
    baseUnitsAt100: { 4: 18, 5: 14, 6: 11, 7: 8.5, 8: 6.5 },
  },
  {
    key: 'HUNTER',
    labelTr: 'Avcı (Fletcher)',
    labelEn: 'Fletcher',
    category: 'craft',
    returnMats: ['LEATHER', 'PLANKS', 'METALBAR', 'CLOTH'],
    baseUnitsAt100: { 4: 18, 5: 14, 6: 11, 7: 8.5, 8: 6.5 },
  },
  {
    key: 'MAGE',
    labelTr: 'Büyücü (Imbuer)',
    labelEn: 'Imbuer',
    category: 'craft',
    returnMats: ['CLOTH', 'PLANKS', 'METALBAR', 'LEATHER'],
    baseUnitsAt100: { 4: 18, 5: 14, 6: 11, 7: 8.5, 8: 6.5 },
  },
  {
    key: 'TOOLMAKER',
    labelTr: 'Alet Ustası (Tinker)',
    labelEn: 'Tinker',
    category: 'craft',
    returnMats: ['PLANKS', 'METALBAR', 'CLOTH', 'LEATHER'],
    baseUnitsAt100: { 4: 18, 5: 14, 6: 11, 7: 8.5, 8: 6.5 },
  },
  {
    key: 'WOOD',
    labelTr: 'Oduncu (Lumberjack)',
    labelEn: 'Lumberjack',
    category: 'gather',
    returnMats: ['WOOD'],
    baseUnitsAt100: { 4: 22, 5: 17, 6: 13, 7: 10, 8: 7.5 },
  },
  {
    key: 'ORE',
    labelTr: 'Madenci (Prospector)',
    labelEn: 'Prospector',
    category: 'gather',
    returnMats: ['ORE'],
    baseUnitsAt100: { 4: 22, 5: 17, 6: 13, 7: 10, 8: 7.5 },
  },
  {
    key: 'FIBER',
    labelTr: 'Toplayıcı (Cropper)',
    labelEn: 'Cropper',
    category: 'gather',
    returnMats: ['FIBER'],
    baseUnitsAt100: { 4: 22, 5: 17, 6: 13, 7: 10, 8: 7.5 },
  },
  {
    key: 'HIDE',
    labelTr: 'Derici (Gamekeeper)',
    labelEn: 'Gamekeeper',
    category: 'gather',
    returnMats: ['HIDE'],
    baseUnitsAt100: { 4: 22, 5: 17, 6: 13, 7: 10, 8: 7.5 },
  },
  {
    key: 'STONE',
    labelTr: 'Taşçı (Stonecutter)',
    labelEn: 'Stonecutter',
    category: 'gather',
    returnMats: ['ROCK'],
    baseUnitsAt100: { 4: 22, 5: 17, 6: 13, 7: 10, 8: 7.5 },
  },
];

export function defaultJournalYieldPct(category: 'craft' | 'gather', tier: number): number {
  if (tier < 8) return 150;
  return category === 'gather' ? 142.5 : 120;
}

/* ---------- Study Fame Math ---------- */
export function calcStudyFame(opts: {
  refinedMatCount: number;
  tier: number;
  enchant: number;
  premium: boolean;
  dailyBonus: number;
  useFocus: boolean;
  quickLearn: boolean;
}): number {
  const perRes = FAME_PER_RESOURCE[opts.tier] ?? 0;
  if (perRes <= 0 || opts.refinedMatCount <= 0) return 0;
  const baseCraftFame = opts.refinedMatCount * perRes * Math.pow(2, Math.max(0, opts.enchant));
  const studyBase = baseCraftFame * 2.75;
  const mult =
    (opts.premium ? 1.5 : 1) *
    (1 + Math.max(0, opts.dailyBonus) / 100) *
    (opts.useFocus ? 1.59 : 1) *
    (opts.quickLearn ? 5 : 1);
  return Math.round(studyBase * mult);
}

const TOTAL_SPEC_FAME_100 = 33_890_000;

export function estimateSpecFameNeeded(fromLevel: number, toLevel: number): number {
  const from = Math.max(0, Math.min(100, fromLevel));
  const to = Math.max(0, Math.min(100, toLevel));
  if (to <= from) return 0;
  const cum = (lvl: number) => Math.pow(lvl / 100, 2.6) * TOTAL_SPEC_FAME_100;
  return Math.round(cum(to) - cum(from));
}

/* ---------- FIFO Portfolio Math ---------- */
export interface PortfolioTrade {
  id: string;
  itemId: string;
  itemName: string;
  quality: number;
  side: 'buy' | 'sell';
  qty: number;
  price: number;
  timestamp: number;
  note?: string;
}

export interface PortfolioPosition {
  key: string;
  itemId: string;
  itemName: string;
  quality: number;
  heldQty: number;
  avgCost: number;
  costBasis: number;
  realizedPl: number;
}

export function computePortfolioFifo(trades: ReadonlyArray<PortfolioTrade>): {
  positions: PortfolioPosition[];
  totalRealizedPl: number;
  totalCostBasis: number;
} {
  const sorted = [...trades].sort((a, b) => a.timestamp - b.timestamp);
  const lotsByKey = new Map<string, Array<{ qty: number; price: number }>>();
  const metaByKey = new Map<string, { itemId: string; itemName: string; quality: number; realizedPl: number }>();

  for (const tr of sorted) {
    if (tr.qty <= 0 || tr.price < 0) continue;
    const key = `${tr.itemId}|${tr.quality}`;
    if (!lotsByKey.has(key)) lotsByKey.set(key, []);
    if (!metaByKey.has(key)) {
      metaByKey.set(key, { itemId: tr.itemId, itemName: tr.itemName, quality: tr.quality, realizedPl: 0 });
    }
    const lots = lotsByKey.get(key)!;
    const meta = metaByKey.get(key)!;

    if (tr.side === 'buy') {
      lots.push({ qty: tr.qty, price: tr.price });
    } else {
      let remaining = tr.qty;
      while (remaining > 0 && lots.length > 0) {
        const head = lots[0];
        const take = Math.min(remaining, head.qty);
        meta.realizedPl += (tr.price - head.price) * take;
        head.qty -= take;
        remaining -= take;
        if (head.qty <= 0) lots.shift();
      }
    }
  }

  const positions: PortfolioPosition[] = [];
  let totalRealizedPl = 0;
  let totalCostBasis = 0;

  for (const [key, meta] of metaByKey.entries()) {
    const lots = lotsByKey.get(key) ?? [];
    const heldQty = lots.reduce((s, l) => s + l.qty, 0);
    const costBasis = lots.reduce((s, l) => s + l.qty * l.price, 0);
    const avgCost = heldQty > 0 ? costBasis / heldQty : 0;
    totalRealizedPl += meta.realizedPl;
    totalCostBasis += costBasis;
    positions.push({
      key,
      itemId: meta.itemId,
      itemName: meta.itemName,
      quality: meta.quality,
      heldQty,
      avgCost,
      costBasis,
      realizedPl: meta.realizedPl,
    });
  }

  return { positions, totalRealizedPl, totalCostBasis };
}
