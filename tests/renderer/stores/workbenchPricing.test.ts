import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import {
  DEFAULT_SALES_FLOOR_PERCENT,
  rowHeldBySalesFloor,
  type WorkbenchQueueRow,
} from "../../../src/lib/tradeWorkbench/queueModel.js";

const STORAGE_KEY = "workbench.pricing";
const custom = {
  strategyId: "median-90d",
  percentOffset: -7.5,
  averageCount: 8,
  averageThreshold: 12,
  marginPercent: 30,
  medianOffset: -2,
  dampMinBelow: 4,
  dampMaxPercent: 20,
  dampMaxPlat: 35,
  outlierPercent: 99,
  salesFloorPercent: 100,
} as const;

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

async function loadStore(stored?: string) {
  if (stored !== undefined) storage.set(STORAGE_KEY, stored);
  vi.resetModules();
  return await import("../../../src/stores/workbenchPricing.js");
}

describe("loading workbench pricing", () => {
  it("starts with the original queue defaults on first use", async () => {
    const { workbenchPricing } = await loadStore();
    expect(get(workbenchPricing)).toEqual({
      strategyId: "cheapest-minus-one",
      percentOffset: -5,
      averageCount: 5,
      averageThreshold: 10,
      marginPercent: 20,
      medianOffset: 0,
      dampMinBelow: 3,
      dampMaxPercent: 15,
      dampMaxPlat: 30,
      outlierPercent: 40,
      salesFloorPercent: 60,
    });
  });

  it.each(["{broken", "null", "[]", "42", '"manual"'])("defaults on %s", async (raw) => {
    const mod = await loadStore(raw);
    expect(get(mod.workbenchPricing)).toEqual(mod.DEFAULT_WORKBENCH_PRICING);
  });

  it("defaults only the missing fields and unknown strategy", async () => {
    const mod = await loadStore(JSON.stringify({ strategyId: "unknown", marginPercent: -5 }));
    expect(get(mod.workbenchPricing)).toEqual({
      ...mod.DEFAULT_WORKBENCH_PRICING,
      marginPercent: -5,
    });
  });

  it("rejects wrong types and non-finite values independently", async () => {
    const mod = await loadStore();
    expect(
      mod.normalizeWorkbenchPricing({
        strategyId: 3,
        percentOffset: NaN,
        averageCount: "4",
        averageThreshold: true,
        marginPercent: Infinity,
        medianOffset: -Infinity,
        outlierPercent: null,
        salesFloorPercent: "0",
        dampMaxPlat: 12,
      }),
    ).toEqual({ ...mod.DEFAULT_WORKBENCH_PRICING, dampMaxPlat: 12 });
  });

  it("defaults out-of-range fields without discarding valid settings", async () => {
    const mod = await loadStore(
      JSON.stringify({
        strategyId: "manual",
        averageCount: 0,
        averageThreshold: -1,
        dampMinBelow: -1,
        dampMaxPercent: 0,
        dampMaxPlat: 0,
        outlierPercent: 100,
        salesFloorPercent: 101,
      }),
    );
    expect(get(mod.workbenchPricing)).toEqual({
      ...mod.DEFAULT_WORKBENCH_PRICING,
      strategyId: "manual",
    });
    expect(mod.normalizeWorkbenchPricing({ outlierPercent: -1, salesFloorPercent: -1 })).toEqual(
      mod.DEFAULT_WORKBENCH_PRICING,
    );
  });

  it("floors average size, requires enough whole listings for depth and rounds plat", async () => {
    const { normalizeWorkbenchPricing } = await loadStore();
    expect(
      normalizeWorkbenchPricing({
        averageCount: 3.9,
        dampMinBelow: 1.1,
        medianOffset: -1.7,
        dampMaxPlat: 7.8,
      }),
    ).toMatchObject({ averageCount: 3, dampMinBelow: 2, medianOffset: -2, dampMaxPlat: 8 });
  });

  it.each([undefined, "{broken"])("holds a low suggestion with storage %s", async (raw) => {
    const mod = await loadStore(raw);
    const { salesFloorPercent } = get(mod.workbenchPricing);
    expect(salesFloorPercent).toBe(DEFAULT_SALES_FLOOR_PERCENT);
    const row = {
      manualPrice: null,
      suggestion: { price: 5 },
      salesMedian48h: 100,
      salesFloorAcknowledgedPrice: null,
    } as WorkbenchQueueRow;
    expect(rowHeldBySalesFloor(row, salesFloorPercent)).toBe(true);
  });
});

describe("saving workbench pricing", () => {
  it("round trips the global settings without writing item cost", async () => {
    const mod = await loadStore();
    const next = { ...custom, marginCost: 25 };
    mod.setWorkbenchPricing(next);
    expect([...storage.keys()]).toEqual([STORAGE_KEY]);
    expect(JSON.parse(storage.get(STORAGE_KEY)!)).toEqual(custom);
    const reopened = await loadStore();
    expect(get(reopened.workbenchPricing)).toEqual(custom);
  });

  it("preserves zero for disabled depth, outlier and sales guards", async () => {
    const mod = await loadStore();
    const off = { ...custom, dampMinBelow: 0, outlierPercent: 0, salesFloorPercent: 0 };
    mod.setWorkbenchPricing(off);
    const reopened = await loadStore();
    expect(get(reopened.workbenchPricing)).toEqual(off);
    expect(reopened.guardsAtDefaults(get(reopened.workbenchPricing))).toBe(false);
  });

  it("keeps last valid inputs while saving other edits", async () => {
    const mod = await loadStore();
    mod.setWorkbenchPricing(custom);
    mod.setWorkbenchPricing({
      ...custom,
      averageCount: NaN,
      outlierPercent: undefined,
      salesFloorPercent: null,
      dampMaxPlat: 0,
      marginPercent: 45,
    });
    const expected = { ...custom, marginPercent: 45 };
    expect(get(mod.workbenchPricing)).toEqual(expected);
    expect(JSON.parse(storage.get(STORAGE_KEY)!)).toEqual(expected);
  });

  it("detects every changed guard and resets only guards on disk and in memory", async () => {
    const mod = await loadStore();
    const defaults = mod.DEFAULT_WORKBENCH_PRICING;
    for (const key of [
      "dampMinBelow",
      "dampMaxPercent",
      "dampMaxPlat",
      "outlierPercent",
      "salesFloorPercent",
    ]) {
      expect(mod.guardsAtDefaults({ ...defaults, [key]: 1 })).toBe(false);
    }
    mod.setWorkbenchPricing(custom);
    mod.resetWorkbenchGuards();
    const expected = {
      ...custom,
      dampMinBelow: defaults.dampMinBelow,
      dampMaxPercent: defaults.dampMaxPercent,
      dampMaxPlat: defaults.dampMaxPlat,
      outlierPercent: defaults.outlierPercent,
      salesFloorPercent: defaults.salesFloorPercent,
    };
    expect(mod.guardsAtDefaults(get(mod.workbenchPricing))).toBe(true);
    expect(get(mod.workbenchPricing)).toEqual(expected);
    expect(JSON.parse(storage.get(STORAGE_KEY)!)).toEqual(expected);
  });
});
