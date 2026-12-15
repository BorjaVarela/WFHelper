import { describe, expect, it } from "vitest";

import { buildModInfo, classifyDropLocation } from "../../config/shared/modInfo";
import { trimWfcdRow } from "../../config/shared/wfcdCategories";

describe("classifyDropLocation", () => {
  it("files open-world bounties under bounty with their planet", () => {
    expect(
      classifyDropLocation("Venus/Orb Vallis (Level 40 - 60 Orb Vallis Bounty), Rotation A"),
    ).toEqual({ kind: "bounty", place: "Venus" });
    expect(
      classifyDropLocation(
        "Deimos/Cambion Drift (Level 50 - 60 Arcana Isolation Vault), Rotation C",
      ),
    ).toEqual({ kind: "bounty", place: "Deimos" });
  });

  it("files node rewards under mission with their planet", () => {
    expect(classifyDropLocation("Mars/Kadesh (Defense), Rotation A")).toEqual({
      kind: "mission",
      place: "Mars",
    });
    expect(classifyDropLocation("Dark Refractory, Deimos/Hive (Exterminate)")).toEqual({
      kind: "mission",
      place: "Deimos",
    });
  });

  it("treats rotation rewards without a node as missions", () => {
    expect(classifyDropLocation("Arbitrations, Rotation B")).toEqual({ kind: "mission" });
  });

  it("splits syndicate offerings from enemy drops", () => {
    expect(classifyDropLocation("Steel Meridian, General")).toEqual({ kind: "syndicate" });
    expect(classifyDropLocation("Corpus Sniper Target")).toEqual({ kind: "enemy" });
  });
});

describe("buildModInfo", () => {
  const synthReflex = {
    category: "Mods",
    type: "Warframe Mod",
    rarity: "Rare",
    polarity: "madurai",
    modSet: "/Lotus/Upgrades/Mods/Sets/Synth/SynthSetMod",
    compatName: "WARFRAME",
    isAugment: true,
    fusionLimit: 3,
    drops: [
      { location: "Venus/Orb Vallis (Level 40 - 60 Orb Vallis Bounty), Rotation A" },
      { location: "Corpus Sniper Target" },
      { location: "Corpus Supra Target" },
    ],
  };

  it("keeps rarity, set, slot and sorted source tags", () => {
    expect(buildModInfo(synthReflex)).toEqual({
      rarity: "Rare",
      polarity: "madurai",
      set: "Synth",
      compat: "WARFRAME",
      augment: true,
      maxRank: 3,
      sources: ["bounty", "enemy", "place:Venus"],
    });
  });

  it("survives the WFCD feed projection", () => {
    const projected = trimWfcdRow({
      uniqueName: "/Lotus/Synth",
      name: "Synth Reflex",
      ...synthReflex,
    });
    expect(buildModInfo(projected ?? {})).toEqual(buildModInfo(synthReflex));
  });

  it("skips rows that are not collectable cards", () => {
    expect(buildModInfo({ category: "Arcanes" })).toBeUndefined();
    expect(buildModInfo({ category: "Mods", type: "Focus Way" })).toBeUndefined();
    expect(buildModInfo({ category: "Mods", type: "Rifle Riven Mod" })).toBeUndefined();
    expect(buildModInfo({ category: "Mods", type: "Mod Set Mod" })).toBeUndefined();
    expect(
      buildModInfo({ category: "Mods", type: "Warframe Mod", excludeFromCodex: true }),
    ).toBeUndefined();
  });

  it("gives a mod with no drop data no sources", () => {
    expect(buildModInfo({ category: "Mods", type: "Melee Mod" })).toEqual({ sources: [] });
  });
});
