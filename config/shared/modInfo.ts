/** Collection facts for one mod, built in main from its @wfcd/items row. */
export interface ModInfo {
  rarity?: string;
  polarity?: string;
  /** Last path segment of the set's uniqueName, e.g. "Synth". */
  set?: string;
  /** WFCD compatName, e.g. "WARFRAME", "AURA", "Rifle". */
  compat?: string;
  augment?: true;
  maxRank?: number;
  /** Sorted tags: drop kinds (`enemy`, `mission`, `bounty`, `syndicate`) and `place:<Planet>`. */
  sources: string[];
}

export const MOD_SOURCE_KINDS = ["enemy", "mission", "bounty", "syndicate"] as const;
export type ModSourceKind = (typeof MOD_SOURCE_KINDS)[number];

export const PLACE_TAG_PREFIX = "place:";

interface ModRow {
  category?: string;
  type?: string;
  rarity?: string;
  polarity?: string;
  modSet?: string;
  compatName?: string;
  isAugment?: boolean;
  fusionLimit?: number;
  excludeFromCodex?: boolean;
  drops?: ReadonlyArray<{ location?: string }>;
}

// Not collectable cards: focus nodes, riven placeholders, set-bonus rows.
const NON_COLLECTION_TYPE = /^(Focus Way|Mod Set Mod)$|Riven Mod$/;

/** Kind and place of one drop location string from @wfcd/items. */
export function classifyDropLocation(location: string): { kind: ModSourceKind; place?: string } {
  const slash = location.indexOf("/");
  // "Dark Refractory, Deimos/..." is a Deimos tileset: file it under the planet.
  const prefix = slash > 0 ? location.slice(0, slash) : "";
  const place = prefix ? prefix.slice(prefix.lastIndexOf(",") + 1).trim() || undefined : undefined;
  if (/Bounty|Isolation Vault|\(Level \d+ - \d+/.test(location)) {
    return place ? { kind: "bounty", place } : { kind: "bounty" };
  }
  if (place) return { kind: "mission", place };
  // "Arbitrations, Rotation A", "Nightmare Mode Rewards, Rotation B"
  if (/,\s*Rotation [A-Z]$/.test(location)) return { kind: "mission" };
  // "Steel Meridian, General", "Conclave, Mistral", "Ventkids, Glinty"
  if (location.includes(", ")) return { kind: "syndicate" };
  return { kind: "enemy" };
}

export function buildModInfo(row: ModRow): ModInfo | undefined {
  if (row.category !== "Mods") return undefined;
  if (row.excludeFromCodex === true) return undefined;
  if (row.type && NON_COLLECTION_TYPE.test(row.type)) return undefined;

  const tags = new Set<string>();
  for (const drop of row.drops ?? []) {
    if (typeof drop.location !== "string" || drop.location.length === 0) continue;
    const { kind, place } = classifyDropLocation(drop.location);
    tags.add(kind);
    if (place) tags.add(`${PLACE_TAG_PREFIX}${place}`);
  }

  const set = row.modSet
    ?.split("/")
    .pop()
    ?.replace(/SetMod$/, "");
  return {
    ...(row.rarity ? { rarity: row.rarity } : {}),
    ...(row.polarity ? { polarity: row.polarity } : {}),
    ...(set ? { set } : {}),
    ...(row.compatName ? { compat: row.compatName } : {}),
    ...(row.isAugment === true ? { augment: true as const } : {}),
    ...(typeof row.fusionLimit === "number" && row.fusionLimit > 0
      ? { maxRank: row.fusionLimit }
      : {}),
    sources: [...tags].sort(),
  };
}
