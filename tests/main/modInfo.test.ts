import { describe, expect, it } from "vitest";

import {
  RENDERER_DROP_LIMIT,
  buildModInfo,
  classifyDropLocation,
} from "../../config/shared/modInfo";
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

  it("files relics apart from enemies", () => {
    expect(classifyDropLocation("Requiem III Relic")).toEqual({ kind: "relic" });
    expect(classifyDropLocation("Requiem III Relic (Radiant)")).toEqual({ kind: "relic" });
    expect(classifyDropLocation("Requiem ETERNA Relic")).toEqual({ kind: "relic" });
  });

  it("files vaults, caches and reward pools under other", () => {
    expect(classifyDropLocation("Derelict Vault")).toEqual({ kind: "other" });
    expect(classifyDropLocation("Sorties")).toEqual({ kind: "other" });
    expect(classifyDropLocation("Rare Orokin Storage Container")).toEqual({ kind: "other" });
    expect(classifyDropLocation("The Descendia: Infernum 20 Triple Arcane Rewards")).toEqual({
      kind: "other",
    });
  });

  it("keeps plain creature names as enemies", () => {
    expect(classifyDropLocation("Terra Crewman")).toEqual({ kind: "enemy" });
    expect(classifyDropLocation("Eidolon Hydrolyst (Capture)")).toEqual({ kind: "enemy" });
    expect(classifyDropLocation("Orb Vallis - Spaceport Enemies")).toEqual({ kind: "enemy" });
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
      sources: ["bounty", "bounty@Venus", "enemy", "place:Venus"],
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

  it("pairs each drop's kind with its own planet", () => {
    const bloodRush = {
      category: "Mods",
      name: "Blood Rush",
      type: "Melee Mod",
      drops: [
        { location: "Lua/Pavlov (Spy), Rotation A", type: "Blood Rush" },
        {
          location: "Deimos/Cambion Drift (Level 30 - 40 Cambion Drift Bounty), Rotation A",
          type: "Blood Rush",
        },
      ],
    };
    const { sources } = buildModInfo(bloodRush) ?? { sources: [] };
    expect(sources).toContain("mission@Lua");
    expect(sources).toContain("bounty@Deimos");
    expect(sources).not.toContain("bounty@Lua");
    expect(sources).not.toContain("mission@Deimos");
  });

  it("ignores drops typed as another card", () => {
    const bodyCount = buildModInfo({
      category: "Mods",
      name: "Body Count",
      type: "Melee Mod",
      drops: [
        {
          location: "Deimos/Cambion Drift (Level 15 - 25 Cambion Drift Bounty), Rotation C",
          type: "Body Count",
        },
        { location: "Jupiter/The Ropalolyst (Assassination)", type: "Amalgam Furax Body Count" },
      ],
    });
    expect(bodyCount?.sources).toEqual(["bounty", "bounty@Deimos", "place:Deimos"]);

    const fass = buildModInfo({
      category: "Mods",
      name: "Fass",
      type: "Parazon Mod",
      drops: [
        { location: "Requiem III Relic", type: "Fass" },
        { location: "Deimos/Munio (Defense), Rotation C", type: "Fass Canticle" },
      ],
    });
    expect(fass?.sources).toEqual(["relic"]);
  });

  it("keeps untyped drops and compares the type without case or padding", () => {
    const info = buildModInfo({
      category: "Mods",
      name: "Fass",
      drops: [
        { location: "Terra Crewman" },
        { location: "Lua/Pavlov (Spy), Rotation A", type: " FASS " },
        { location: "Jupiter/Io (Defense)", type: "" },
      ],
    });
    expect(info?.sources).toEqual([
      "enemy",
      "mission",
      "mission@Jupiter",
      "mission@Lua",
      "place:Jupiter",
      "place:Lua",
    ]);
  });

  it("builds tags only from the drops the renderer receives", () => {
    const filler = Array.from({ length: RENDERER_DROP_LIMIT }, () => ({
      location: "Terra Crewman",
    }));
    const info = buildModInfo({
      category: "Mods",
      drops: [...filler, { location: "Lua/Pavlov (Spy), Rotation A" }],
    });
    expect(info?.sources).toEqual(["enemy"]);
    const within = buildModInfo({
      category: "Mods",
      drops: [...filler.slice(1), { location: "Lua/Pavlov (Spy), Rotation A" }],
    });
    expect(within?.sources).toContain("place:Lua");
  });

  it("drops malformed fields instead of throwing", () => {
    const cases = [
      { modSet: ["/Lotus/Sets/Synth/SynthSetMod"], rarity: 3, polarity: {}, compatName: 7 },
      { modSet: 12, isAugment: "true", fusionLimit: "5" },
      { fusionLimit: Number.NaN },
      { fusionLimit: Number.POSITIVE_INFINITY },
      { drops: "Venus" },
      { drops: { length: 3 } },
      { drops: [null, 4, "x", [], { location: 9 }, { location: "" }, { type: "Mod" }] },
    ];
    for (const patch of cases) {
      expect(buildModInfo({ category: "Mods", type: "Melee Mod", ...patch })).toEqual({
        sources: [],
      });
    }
    expect(
      buildModInfo({ category: "Mods", type: 5, name: 5, drops: [{ location: "Terra Crewman" }] }),
    ).toEqual({ sources: ["enemy"] });
  });
});
