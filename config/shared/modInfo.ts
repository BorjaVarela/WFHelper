/** Collection facts for one mod, built in main from its @wfcd/items row. */
export interface ModInfo {
  rarity?: string;
  polarity?: string;
  /** Last path segment of the set's uniqueName, e.g. "Synth". */
  set?: string;
  /** WFCD compatName, e.g. "WARFRAME", "AURA", "Rifle". */
  compat?: string;
  augment?: true;
  /** Fusion limit. Not named maxRank: rank extraction finds that key anywhere in a db entry. */
  rankCap?: number;
  /**
   * Sorted tags: drop kinds (`enemy`, `mission`, `bounty`, `syndicate`, `relic`, `other`), `place:<Planet>`
   * and `<kind>@<Planet>` for each drop that has both.
   */
  sources: string[];
}

export const MOD_SOURCE_KINDS = [
  "enemy",
  "mission",
  "bounty",
  "syndicate",
  "relic",
  "other",
] as const;
export type ModSourceKind = (typeof MOD_SOURCE_KINDS)[number];

export const PLACE_TAG_PREFIX = "place:";

/** Tag of a drop of one kind on one planet, so "Bounty" + "Lua" needs a Lua bounty. */
export function pairedSourceTag(kind: string, place: string): string {
  return `${kind}@${place}`;
}

/** The renderer receives this many drops per item; tags come from the same ones. */
export const RENDERER_DROP_LIMIT = 20;

// Fields are unknown: rows come from a cached feed file and are checked before use.
interface ModRow {
  category?: unknown;
  name?: unknown;
  type?: unknown;
  rarity?: unknown;
  polarity?: unknown;
  modSet?: unknown;
  compatName?: unknown;
  isAugment?: unknown;
  fusionLimit?: unknown;
  excludeFromCodex?: unknown;
  drops?: unknown;
}

// Not collectable cards: focus nodes, riven placeholders, set-bonus rows.
const NON_COLLECTION_TYPE = /^(Focus Way|Mod Set Mod)$|Riven Mod$/;

// Not enemies: "Derelict Vault", "Sorties", "Rare Orokin Storage Container", "... Rewards".
const NON_ENEMY_LOCATION =
  /\b(?:Vaults?|Cache|Sorties?|Events?|Rewards?|Hoard)\b|Storage Container/i;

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
  // "Requiem III Relic", "Requiem III Relic (Radiant)"
  if (/ Relic\b/.test(location)) return { kind: "relic" };
  if (NON_ENEMY_LOCATION.test(location)) return { kind: "other" };
  return { kind: "enemy" };
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sourceTags(drops: unknown, name: string | undefined): string[] {
  if (!Array.isArray(drops)) return [];
  const own = name?.trim().toLowerCase();
  const tags = new Set<string>();
  // The first RENDERER_DROP_LIMIT only: the details modal can show nothing past them.
  for (const drop of drops.slice(0, RENDERER_DROP_LIMIT) as unknown[]) {
    if (!isRecord(drop)) continue;
    const location = text(drop.location);
    if (!location) continue;
    // A drop typed as another card ("Amalgam Furax Body Count") is not this mod's.
    const type = typeof drop.type === "string" ? drop.type.trim().toLowerCase() : "";
    if (own && type && type !== own) continue;
    const { kind, place } = classifyDropLocation(location);
    tags.add(kind);
    if (place) {
      tags.add(`${PLACE_TAG_PREFIX}${place}`);
      tags.add(pairedSourceTag(kind, place));
    }
  }
  return [...tags].sort();
}

export function buildModInfo(row: ModRow): ModInfo | undefined {
  if (row.category !== "Mods") return undefined;
  if (row.excludeFromCodex === true) return undefined;
  const type = text(row.type);
  if (type && NON_COLLECTION_TYPE.test(type)) return undefined;

  const set = text(row.modSet)
    ?.split("/")
    .pop()
    ?.replace(/SetMod$/, "");
  const rarity = text(row.rarity);
  const polarity = text(row.polarity);
  const compat = text(row.compatName);
  const rankCap =
    typeof row.fusionLimit === "number" && Number.isFinite(row.fusionLimit) && row.fusionLimit > 0
      ? row.fusionLimit
      : undefined;
  return {
    ...(rarity ? { rarity } : {}),
    ...(polarity ? { polarity } : {}),
    ...(set ? { set } : {}),
    ...(compat ? { compat } : {}),
    ...(row.isAugment === true ? { augment: true as const } : {}),
    ...(rankCap ? { rankCap } : {}),
    sources: sourceTags(row.drops, text(row.name)),
  };
}
