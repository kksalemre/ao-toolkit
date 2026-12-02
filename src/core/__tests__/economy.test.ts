import { describe, expect, it } from 'vitest';
import {
  buildAlbionItemId,
  calcReturnRate,
  calcSalvageSilverReturn,
  calcStationFeeSilver,
  calcStudyFame,
  computePortfolioFifo,
  estimateCraftItemValue,
  estimateRefinedItemValue,
  estimateSpecFameNeeded,
  getCraftBonusCity,
  getEnchantCurrencyCount,
  getJournalForItem,
  getMarketFees,
  solveTransmutationGrid,
} from '../economy';

describe('economy core', () => {
  it('formats enchanted resources vs equipment correctly', () => {
    expect(buildAlbionItemId('T5_FIBER', 2)).toBe('T5_FIBER_LEVEL2@2');
    expect(buildAlbionItemId('T4_PLANKS', 1)).toBe('T4_PLANKS_LEVEL1@1');
    expect(buildAlbionItemId('T3_WOOD', 1)).toBe('T3_WOOD@1');
    expect(buildAlbionItemId('T6_MAIN_RAPIER_MORGANA', 1)).toBe('T6_MAIN_RAPIER_MORGANA@1');
    expect(buildAlbionItemId('T6_MAIN_RAPIER_MORGANA', 0)).toBe('T6_MAIN_RAPIER_MORGANA');
  });

  it('computes real Albion RRR including daily bonus and hideout bonus', () => {
    expect(calcReturnRate({ mode: 'refine', bonusCity: false, useFocus: false })).toBe(15.25);
    expect(calcReturnRate({ mode: 'refine', bonusCity: true, useFocus: false })).toBe(36.71);
    expect(calcReturnRate({ mode: 'refine', bonusCity: true, useFocus: true })).toBe(53.92);
    expect(calcReturnRate({ mode: 'refine', bonusCity: true, useFocus: true, dailyBonus: 20 })).toBe(57.81);
    expect(calcReturnRate({ mode: 'craft', bonusCity: true, useFocus: false })).toBe(24.81);
    expect(calcReturnRate({ mode: 'craft', bonusCity: false, useFocus: false, hideoutBonus: 40 })).toBe(28.57);
    expect(calcReturnRate({ mode: 'craft', bonusCity: false, useFocus: true, hideoutBonus: 40 })).toBe(49.75);
  });

  it('computes market tax and setup fees accurately', () => {
    expect(getMarketFees(true, 'order')).toEqual({ salesTax: 4, setupFee: 2.5 });
    expect(getMarketFees(false, 'order')).toEqual({ salesTax: 8, setupFee: 2.5 });
    expect(getMarketFees(true, 'instant')).toEqual({ salesTax: 4, setupFee: 0 });
    expect(getMarketFees(false, 'instant')).toEqual({ salesTax: 8, setupFee: 0 });
  });

  it('calculates station usage fee from nutrition formula', () => {
    expect(estimateRefinedItemValue(4, 0)).toBe(16);
    expect(estimateRefinedItemValue(6, 1)).toBe(128);
    expect(estimateCraftItemValue(24, 4, 0)).toBe(384);
    expect(calcStationFeeSilver(10_000, 500)).toBe(5625);
  });

  it('maps craft bonus cities and enchant currency counts', () => {
    expect(getCraftBonusCity('DAGGER', null, 'WEAPON')).toBe('Bridgewatch');
    expect(getCraftBonusCity('SWORD', null, 'WEAPON')).toBe('Lymhurst');
    expect(getCraftBonusCity(null, 'PLATE', 'ARMOR')).toBe('Bridgewatch');
    expect(getCraftBonusCity(null, null, 'BAG')).toBe('Brecilien');
    expect(getEnchantCurrencyCount('T6_2H_BOW')).toBe(192);
    expect(getEnchantCurrencyCount('T6_MAIN_SWORD')).toBe(144);
    expect(getEnchantCurrencyCount('T6_ARMOR_PLATE_SET1')).toBe(96);
    expect(getEnchantCurrencyCount('T6_HEAD_PLATE_SET1')).toBe(48);
  });

  it('resolves craft journals and fill fraction accurately', () => {
    const j = getJournalForItem('WEAPON', 'DAGGER', null, 4, 0, 24);
    expect(j?.emptyId).toBe('T4_JOURNAL_HUNTER_EMPTY');
    expect(j?.fullId).toBe('T4_JOURNAL_HUNTER_FULL');
    expect(j?.fillFraction).toBeCloseTo(540 / 900, 4);
    expect(getJournalForItem('FOOD', null, null, 6, 0, 10)).toBeNull();
  });

  it('solves transmutation DP paths and calculates salvage silver', () => {
    expect(calcSalvageSilverReturn(1000)).toBe(750);
    const buy = new Map<string, number>([
      ['T4_WOOD', 100],
      ['T5_WOOD', 1200],
    ]);
    const sell = new Map<string, number>([['T5_WOOD', 1500]]);
    const nodes = solveTransmutationGrid({
      resource: 'WOOD',
      marketBuy: buy,
      marketSell: sell,
      stationRate: 0,
      globalMult: 1,
      sellDeductFrac: 0.065,
    });
    const t5 = nodes.find((n) => n.tier === 5 && n.enchant === 0)!;
    // T4.0 (100) + 500 step fee = 600 < direct buy 1200
    expect(t5.bestCost).toBe(600);
    expect(t5.steps).toBe(1);
    expect(t5.saving).toBe(600);
    expect(t5.profit).toBeCloseTo(1500 * 0.935 - 600, 2);
  });

  it('computes study fame and FIFO portfolio P/L accurately', () => {
    const fame = calcStudyFame({
      refinedMatCount: 24,
      tier: 4,
      enchant: 0,
      premium: true,
      dailyBonus: 0,
      useFocus: false,
      quickLearn: false,
    });
    // 24 * 22.5 * 2.75 * 1.5 = 2227.5 -> 2228
    expect(fame).toBe(2228);
    expect(estimateSpecFameNeeded(10, 50)).toBeGreaterThan(estimateSpecFameNeeded(1, 10));

    const pf = computePortfolioFifo([
      { id: '1', itemId: 'T6_BAG', itemName: "Master's Bag", quality: 1, side: 'buy', qty: 10, price: 1000, timestamp: 1 },
      { id: '2', itemId: 'T6_BAG', itemName: "Master's Bag", quality: 1, side: 'buy', qty: 10, price: 2000, timestamp: 2 },
      { id: '3', itemId: 'T6_BAG', itemName: "Master's Bag", quality: 1, side: 'sell', qty: 15, price: 2500, timestamp: 3 },
    ]);
    expect(pf.positions[0].heldQty).toBe(5);
    expect(pf.positions[0].avgCost).toBe(2000);
    // Sold 10 @1000 (+15,000) + 5 @2000 (+2,500) = 17,500 realized P/L
    expect(pf.totalRealizedPl).toBe(17500);
    expect(pf.totalCostBasis).toBe(10000);
  });
});
