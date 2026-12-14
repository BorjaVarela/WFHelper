import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  resetItemSetCacheForTest,
  fetchItemSet,
  getCachedItemSet,
  parseItemSet,
  shortPartLabels,
} from "../../../../src/lib/wfm/itemSet.js";

function member(slug: string, name: string, quantityInSet?: number, setRoot = false) {
  return {
    id: `${slug}-id`,
    slug,
    gameRef: `/Lotus/${slug}`,
    setRoot,
    ...(quantityInSet === undefined ? {} : { quantityInSet }),
    i18n: { en: { name, thumb: `items/images/en/thumbs/${slug}.png` } },
  };
}

const BO_PRIME = {
  data: {
    id: "bo",
    items: [
      member("bo_prime_set", "Bo Prime Set", undefined, true),
      member("bo_prime_blueprint", "Bo Prime Blueprint", 1),
      member("bo_prime_handle", "Bo Prime Handle", 1),
      member("bo_prime_ornament", "Bo Prime Ornament", 2),
    ],
  },
};

describe("parseItemSet", () => {
  it("puts the set first and keeps each part's quantity", () => {
    const set = parseItemSet(BO_PRIME, "bo_prime_handle");

    expect(set?.setSlug).toBe("bo_prime_set");
    expect(set?.members.map((entry) => [entry.slug, entry.quantityInSet, entry.isRoot])).toEqual([
      ["bo_prime_set", 1, true],
      ["bo_prime_blueprint", 1, false],
      ["bo_prime_handle", 1, false],
      ["bo_prime_ornament", 2, false],
    ]);
    expect(set?.members[1].thumb).toContain("bo_prime_blueprint.png");
    expect(set?.members[1].gameRef).toBe("/Lotus/bo_prime_blueprint");
  });

  it("finds the root wherever warframe.market lists it", () => {
    const items = [...BO_PRIME.data.items.slice(1), BO_PRIME.data.items[0]];

    expect(parseItemSet({ data: { items } }, "bo_prime_set")?.members[0].slug).toBe("bo_prime_set");
  });

  it("rejects a lone item, a missing root and a set the slug is not in", () => {
    expect(parseItemSet({ data: { items: [member("forma_blueprint", "Forma", 1)] } }, "x")).toBe(
      null,
    );
    expect(parseItemSet({ data: { items: BO_PRIME.data.items.slice(1) } }, "bo_prime_handle")).toBe(
      null,
    );
    expect(parseItemSet(BO_PRIME, "ash_prime_set")).toBe(null);
  });

  it("rejects a malformed part rather than guessing its quantity", () => {
    const items = [...BO_PRIME.data.items.slice(0, 3), member("bo_prime_ornament", "Ornament")];

    expect(parseItemSet({ data: { items } }, "bo_prime_set")).toBe(null);
    expect(parseItemSet({ data: null }, "bo_prime_set")).toBe(null);
    expect(parseItemSet(null, "bo_prime_set")).toBe(null);
  });
});

describe("fetchItemSet", () => {
  let wfmPublicGet: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetItemSetCacheForTest();
    wfmPublicGet = vi.fn();
    vi.stubGlobal("window", { api: { wfmPublicGet } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks once and answers every member of the set from the cache", async () => {
    wfmPublicGet.mockResolvedValue({ status: 200, body: BO_PRIME });

    const set = await fetchItemSet("bo_prime_handle");

    expect(wfmPublicGet).toHaveBeenCalledWith({ lookup: "set", slug: "bo_prime_handle" });
    expect(getCachedItemSet("bo_prime_set")).toBe(set);
    expect(getCachedItemSet("bo_prime_ornament")).toBe(set);
    await expect(fetchItemSet("bo_prime_blueprint")).resolves.toBe(set);
    expect(wfmPublicGet).toHaveBeenCalledTimes(1);
  });

  it("remembers an item that is in no set", async () => {
    wfmPublicGet.mockResolvedValue({ status: 404, body: null });

    await expect(fetchItemSet("forma_blueprint")).resolves.toBe(null);
    await expect(fetchItemSet("forma_blueprint")).resolves.toBe(null);
    expect(wfmPublicGet).toHaveBeenCalledTimes(1);
  });

  it("asks again after warframe.market fails to answer", async () => {
    wfmPublicGet
      .mockResolvedValueOnce({ status: null, body: null })
      .mockResolvedValueOnce({ status: 429, body: null })
      .mockResolvedValueOnce({ status: 200, body: BO_PRIME });

    await expect(fetchItemSet("bo_prime_set")).resolves.toBe(null);
    await expect(fetchItemSet("bo_prime_set")).resolves.toBe(null);
    await expect(fetchItemSet("bo_prime_set")).resolves.not.toBe(null);
    expect(wfmPublicGet).toHaveBeenCalledTimes(3);
  });

  it("shares one request between overlapping calls", async () => {
    wfmPublicGet.mockResolvedValue({ status: 200, body: BO_PRIME });

    const [first, second] = await Promise.all([
      fetchItemSet("bo_prime_set"),
      fetchItemSet("bo_prime_set"),
    ]);

    expect(first).toBe(second);
    expect(wfmPublicGet).toHaveBeenCalledTimes(1);
  });
});

describe("shortPartLabels", () => {
  it("drops the words every part shares", () => {
    expect(
      shortPartLabels([
        "Banshee Prime Blueprint",
        "Banshee Prime Chassis Blueprint",
        "Banshee Prime Neuroptics Blueprint",
      ]),
    ).toEqual(["Blueprint", "Chassis Blueprint", "Neuroptics Blueprint"]);
  });

  it("stops at the first word the parts disagree on", () => {
    expect(
      shortPartLabels([
        "Kavasa Prime Band",
        "Kavasa Prime Buckle",
        "Kavasa Prime Kubrow Collar Blueprint",
      ]),
    ).toEqual(["Band", "Buckle", "Kubrow Collar Blueprint"]);
  });

  it("keeps full labels when stripping would empty one or nothing is shared", () => {
    expect(shortPartLabels(["Akbronco Prime", "Akbronco Prime Link"])).toEqual([
      "Akbronco Prime",
      "Akbronco Prime Link",
    ]);
    expect(shortPartLabels(["Bronco Prime Barrel", "Akbronco Link"])).toEqual([
      "Bronco Prime Barrel",
      "Akbronco Link",
    ]);
    expect(shortPartLabels(["Solo"])).toEqual(["Solo"]);
  });
});
