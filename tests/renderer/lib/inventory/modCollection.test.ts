import { describe, expect, it } from "vitest";

import {
  DEFAULT_MOD_FILTERS,
  buildMissingModItems,
  MOD_SOURCE_LABEL_KEYS,
  countActiveModFilters,
  isMissingModRow,
  matchesModFilters,
  missingModItemsFor,
  modCollectionNeedsInventory,
  modDbKey,
  modFilterOptions,
  modSetLabel,
  modSetProgress,
  modSlotOf,
  parseModFilters,
  type ModCollectionFilters,
} from "../../../../src/lib/inventory/modCollection.js";
import type { ItemDbEntry } from "../../../../src/types/inventory.js";

const SYNTH_REFLEX = "/Lotus/Upgrades/Mods/Sets/Synth/WarframeSynthReflexMod";
const SYNTH_DECONSTRUCT = "/Lotus/Upgrades/Mods/Sets/Synth/WarframeSynthDeconstructMod";
const SYNTH_FIBER = "/Lotus/Upgrades/Mods/Sets/Synth/WarframeSynthFiberMod";
const SERRATION = "/Lotus/Upgrades/Mods/Rifle/WeaponDamageAmountMod";
const PVP_SERRATION = "/Lotus/Upgrades/Mods/PvPMods/Rifle/WeaponDamageAmountMod";
const CORROSIVE = "/Lotus/Upgrades/Mods/Aura/CorrosiveProjectionMod";

const DB: Record<string, ItemDbEntry> = {
  [SYNTH_REFLEX]: {
    name: "Synth Reflex",
    category: "Mods",
    type: "Warframe Mod",
    tradable: true,
    mod: {
      rarity: "Rare",
      set: "Synth",
      rankCap: 3,
      sources: ["bounty", "bounty@Venus", "enemy", "place:Venus"],
    },
  },
  [SYNTH_DECONSTRUCT]: {
    name: "Synth Deconstruct",
    category: "Mods",
    type: "Warframe Mod",
    tradable: true,
    mod: { rarity: "Rare", set: "Synth", rankCap: 5, sources: ["enemy"] },
  },
  [SYNTH_FIBER]: {
    name: "Synth Fiber",
    category: "Mods",
    type: "Warframe Mod",
    tradable: true,
    mod: {
      rarity: "Rare",
      set: "Synth",
      rankCap: 5,
      sources: ["bounty", "bounty@Venus", "place:Venus"],
    },
  },
  [PVP_SERRATION]: {
    name: "Serration",
    category: "Mods",
    type: "Primary Mod",
    tradable: false,
    mod: { rarity: "Common", compat: "Rifle", sources: [] },
  },
  [SERRATION]: {
    name: "Serration",
    category: "Mods",
    type: "Primary Mod",
    tradable: true,
    mod: {
      rarity: "Common",
      compat: "Rifle",
      rankCap: 10,
      sources: ["mission", "mission@Mars", "place:Mars"],
    },
  },
  [CORROSIVE]: {
    name: "Corrosive Projection",
    category: "Mods",
    type: "Warframe Mod",
    tradable: true,
    mod: { rarity: "Rare", compat: "AURA", sources: ["syndicate"] },
  },
  "/Lotus/Upgrades/Focus/Power/PowerNode": { name: "Focus node", category: "Mods" },
  "/Lotus/Weapons/Tenno/Rifle/Braton": { name: "Braton", category: "Primary" },
};

const owned = [{ internalName: `${SYNTH_DECONSTRUCT}#r0m5`, name: "Synth Deconstruct", amount: 1 }];

function filters(patch: Partial<ModCollectionFilters> = {}): ModCollectionFilters {
  return { ...DEFAULT_MOD_FILTERS, ...patch };
}

describe("buildMissingModItems", () => {
  it("lists each unowned collection mod once, with no copies", () => {
    const missing = buildMissingModItems(DB, owned);
    expect(missing.map((item) => item.name).sort()).toEqual([
      "Corrosive Projection",
      "Serration",
      "Synth Fiber",
      "Synth Reflex",
    ]);
    for (const item of missing) {
      expect(item.amount).toBe(0);
      expect(item.inventoryGroup).toBe("mods");
      expect(item.inventoryKey).toBe(`${item.internalName}#missing`);
    }
  });

  it("keeps the tradable copy when two cards share a name", () => {
    const serration = buildMissingModItems(DB, owned).find((item) => item.name === "Serration");
    expect(serration?.internalName).toBe(SERRATION);
    expect(serration?.tradable).toBe(true);
    expect(serration?.maxRank).toBe(10);
  });

  it("counts an owned copy under another uniqueName as owned", () => {
    const missing = buildMissingModItems(DB, [
      ...owned,
      { internalName: `${PVP_SERRATION}#r0m10`, name: "Serration" },
    ]);
    expect(missing.some((item) => item.name === "Serration")).toBe(false);
  });
});

describe("missingModItemsFor", () => {
  it("builds no missing rows until an inventory is loaded", () => {
    expect(missingModItemsFor(DB, [], "all", false)).toEqual([]);
    expect(missingModItemsFor(DB, [], "missing", false)).toEqual([]);
    expect(missingModItemsFor(DB, [], "all", true).length).toBeGreaterThan(0);
  });

  it("builds none while only owned mods are listed", () => {
    expect(missingModItemsFor(DB, owned, "owned", true)).toEqual([]);
  });

  it("matches buildMissingModItems once loaded", () => {
    expect(missingModItemsFor(DB, owned, "missing", true)).toEqual(buildMissingModItems(DB, owned));
  });
});

describe("modCollectionNeedsInventory", () => {
  it("asks for an inventory only when unowned mods would be listed", () => {
    expect(modCollectionNeedsInventory("all", false)).toBe(true);
    expect(modCollectionNeedsInventory("missing", false)).toBe(true);
    expect(modCollectionNeedsInventory("owned", false)).toBe(false);
    expect(modCollectionNeedsInventory("all", true)).toBe(false);
  });
});

describe("isMissingModRow", () => {
  it("is true for the rows built for unowned mods", () => {
    const [row] = buildMissingModItems(DB, owned);
    expect(row.amount).toBe(0);
    // Base inventory items (what the cards render) carry the inventoryKey as internalName.
    expect(isMissingModRow({ internalName: row.inventoryKey ?? "" })).toBe(true);
    expect(isMissingModRow({ internalName: `${SYNTH_REFLEX}#missing` })).toBe(true);
  });

  it("is false for owned mods and for Full Sets incomplete-set rows", () => {
    expect(isMissingModRow({ internalName: `${SYNTH_DECONSTRUCT}#r0m5` })).toBe(false);
    // fullSets.ts rows hold amount 0 too but key by the item itself.
    expect(isMissingModRow({ internalName: "/Lotus/Powersuits/Excalibur/ExcaliburPrime" })).toBe(
      false,
    );
    expect(isMissingModRow({})).toBe(false);
  });
});

describe("matchesModFilters", () => {
  const ownedRow = { internalName: `${SYNTH_DECONSTRUCT}#r0m5`, amount: 1 };
  const missingRow = { internalName: `${SYNTH_REFLEX}#missing`, amount: 0 };

  it("splits owned and missing", () => {
    expect(matchesModFilters(ownedRow, DB, filters())).toBe(true);
    expect(matchesModFilters(missingRow, DB, filters())).toBe(false);
    expect(matchesModFilters(missingRow, DB, filters({ ownership: "all" }))).toBe(true);
    expect(matchesModFilters(ownedRow, DB, filters({ ownership: "missing" }))).toBe(false);
  });

  it("filters by set, rarity, slot, source and planet", () => {
    const all = filters({ ownership: "all" });
    expect(matchesModFilters(missingRow, DB, { ...all, set: "Synth" })).toBe(true);
    expect(matchesModFilters(missingRow, DB, { ...all, set: "Augur" })).toBe(false);
    expect(matchesModFilters(missingRow, DB, { ...all, rarity: "Common" })).toBe(false);
    expect(matchesModFilters(missingRow, DB, { ...all, slot: "warframe" })).toBe(true);
    expect(matchesModFilters(missingRow, DB, { ...all, source: "bounty" })).toBe(true);
    expect(matchesModFilters(ownedRow, DB, { ...all, source: "bounty" })).toBe(false);
    expect(matchesModFilters(missingRow, DB, { ...all, place: "Venus" })).toBe(true);
    expect(matchesModFilters(missingRow, DB, { ...all, place: "Mars" })).toBe(false);
  });

  it("needs one drop to match both the source and the planet", () => {
    const BLOOD_RUSH = "/Lotus/Upgrades/Mods/Melee/WeaponCritChanceBonusMod";
    const db: Record<string, ItemDbEntry> = {
      [BLOOD_RUSH]: {
        name: "Blood Rush",
        category: "Mods",
        type: "Melee Mod",
        mod: {
          sources: [
            "bounty",
            "bounty@Deimos",
            "mission",
            "mission@Lua",
            "place:Deimos",
            "place:Lua",
          ],
        },
      },
    };
    const row = { internalName: `${BLOOD_RUSH}#missing`, amount: 0 };
    const all = filters({ ownership: "all" });
    expect(matchesModFilters(row, db, { ...all, source: "bounty", place: "Lua" })).toBe(false);
    expect(matchesModFilters(row, db, { ...all, source: "mission", place: "Lua" })).toBe(true);
    expect(matchesModFilters(row, db, { ...all, source: "bounty", place: "Deimos" })).toBe(true);
    expect(matchesModFilters(row, db, { ...all, source: "mission", place: "Deimos" })).toBe(false);
    // Either alone keeps the plain tags.
    expect(matchesModFilters(row, db, { ...all, source: "bounty" })).toBe(true);
    expect(matchesModFilters(row, db, { ...all, place: "Lua" })).toBe(true);
  });
});

describe("helpers", () => {
  it("strips the rank and missing suffixes from row keys", () => {
    expect(modDbKey(`${SYNTH_REFLEX}#r3m3`)).toBe(SYNTH_REFLEX);
    expect(modDbKey(`${SYNTH_REFLEX}#missing`)).toBe(SYNTH_REFLEX);
    expect(modDbKey(SYNTH_REFLEX)).toBe(SYNTH_REFLEX);
  });

  it("puts auras in their own slot", () => {
    expect(modSlotOf(DB[CORROSIVE])).toBe("aura");
    expect(modSlotOf(DB[SERRATION])).toBe("primary");
    expect(modSlotOf(undefined)).toBe("other");
  });

  it("offers only the sets and planets the data has", () => {
    expect(modFilterOptions(DB)).toEqual({ sets: ["Synth"], places: ["Mars", "Venus"] });
  });

  it("shows the in-game set names and sorts options by them", () => {
    expect(modSetLabel("Hawk")).toBe("Aero");
    expect(modSetLabel("Ashen")).toBe("Carnis");
    expect(modSetLabel("Boneblade")).toBe("Jugulus");
    expect(modSetLabel("Raptor")).toBe("Motus");
    expect(modSetLabel("Spider")).toBe("Proton");
    expect(modSetLabel("Femur")).toBe("Saxum");
    expect(modSetLabel("Synth")).toBe("Synth");

    const db: Record<string, ItemDbEntry> = {};
    for (const [i, set] of ["Hawk", "Synth", "Spider", "Augur", "Femur"].entries()) {
      db[`/Lotus/Upgrades/Mods/${i}`] = {
        name: set,
        category: "Mods",
        mod: { set, sources: [] },
      };
    }
    // Aero, Augur, Proton, Saxum, Synth
    expect(modFilterOptions(db).sets).toEqual(["Hawk", "Augur", "Spider", "Femur", "Synth"]);
  });

  it("labels every source kind, relics and other included", () => {
    expect(MOD_SOURCE_LABEL_KEYS.relic).toBe("common.relics");
    expect(MOD_SOURCE_LABEL_KEYS.other).toBe("mods.source.other");
    expect(parseModFilters(JSON.stringify({ source: "relic" })).source).toBe("relic");
    expect(parseModFilters(JSON.stringify({ source: "other" })).source).toBe("other");
  });

  it("counts distinct owned cards of a set", () => {
    expect(modSetProgress("Synth", DB, owned)).toEqual({ set: "Synth", owned: 1, total: 3 });
    expect(
      modSetProgress("Synth", DB, [{ internalName: `${SYNTH_REFLEX}#r0m3`, amount: 0 }]).owned,
    ).toBe(0);
  });

  it("counts every narrowing filter but not ownership", () => {
    expect(countActiveModFilters(filters({ ownership: "missing" }))).toBe(0);
    expect(countActiveModFilters(filters({ set: "Synth", place: "Venus" }))).toBe(2);
  });

  it("restores saved filters and drops unknown values", () => {
    expect(parseModFilters(null)).toEqual(DEFAULT_MOD_FILTERS);
    expect(parseModFilters("not json")).toEqual(DEFAULT_MOD_FILTERS);
    expect(
      parseModFilters(
        JSON.stringify({
          ownership: "missing",
          slot: "aura",
          rarity: "Mythic",
          source: "x",
          set: "Synth",
        }),
      ),
    ).toEqual({ ...DEFAULT_MOD_FILTERS, ownership: "missing", slot: "aura", set: "Synth" });
  });
});
