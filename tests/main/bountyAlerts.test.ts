import { describe, expect, it } from "vitest";

import {
  bountyJobKey,
  collectBountyAlertHits,
  formatBountyAlertBody,
  normaliseBountyAlerts,
  normaliseChallengeName,
  syndicateDisplayName,
  type BountyAlert,
} from "../../config/shared/bountyAlerts";
import {
  findBountyAlert,
  toggledBountyAlerts,
  watchedBountyCount,
} from "../../src/lib/world/bountyAlerts";

const hex = { syndicate: "The Hex", syndicateKey: "HexSyndicate" };
const safeCracker = {
  type: "Survival",
  challenge: "/Lotus/Types/Challenges/Vania/VaniaSafeCracker",
  challengeDesc: "Crack 3 safes",
  enemyLevels: [95, 100],
};

describe("normaliseChallengeName", () => {
  it("drops the difficulty so every tier of a challenge is one bounty", () => {
    expect(normaliseChallengeName("/a/ZarimanKillCorpusHardChallenge")).toBe("ZarimanKillCorpus");
    expect(normaliseChallengeName("/a/EntratiLabKillMurmurEasyChallenge")).toBe(
      "EntratiLabKillMurmur",
    );
    expect(normaliseChallengeName("/a/TauKillEximusVeryHardChallenge")).toBe("TauKillEximus");
    expect(normaliseChallengeName("/a/VaniaDestroyHazardsNormal")).toBe("VaniaDestroyHazards");
    expect(normaliseChallengeName("/a/VaniaSafeCracker")).toBe("VaniaSafeCracker");
  });
});

describe("bountyJobKey", () => {
  it("keys seed bounties by challenge and free-roam bounties by job", () => {
    expect(bountyJobKey(safeCracker)).toBe("challenge:VaniaSafeCracker");
    expect(bountyJobKey({ jobType: "/Lotus/Types/Gameplay/Eidolon/Jobs/AttritionBountyCap" })).toBe(
      "job:/Lotus/Types/Gameplay/Eidolon/Jobs/AttritionBountyCap",
    );
    expect(bountyJobKey({ type: "Capture" })).toBeNull();
  });
});

describe("collectBountyAlertHits", () => {
  const alerts: BountyAlert[] = [
    {
      id: "a",
      syndicateKey: "HexSyndicate",
      jobKey: "challenge:VaniaSafeCracker",
      missionType: "Survival",
    },
  ];
  const board = (expiry: string, jobs: unknown[], syndicateKey = "HexSyndicate") => [
    { syndicate: "The Hex", syndicateKey, expiry, jobs },
  ];

  it("primes without ringing, then rings once per rotation", () => {
    const seen = new Set<string>();
    expect(collectBountyAlertHits(board("r1", [safeCracker]), alerts, seen, true)).toEqual([]);
    expect(collectBountyAlertHits(board("r1", [safeCracker]), alerts, seen, false)).toEqual([]);
    const hits = collectBountyAlertHits(board("r2", [safeCracker]), alerts, seen, false);
    expect(hits).toHaveLength(1);
    expect(formatBountyAlertBody(hits[0]!)).toBe("The Hex: Survival 95-100 - Crack 3 safes");
    expect(collectBountyAlertHits(board("r2", [safeCracker]), alerts, seen, false)).toEqual([]);
  });

  it("does not ring again when a board drops out and comes back", () => {
    const seen = new Set<string>();
    collectBountyAlertHits(board("r1", []), alerts, seen, true);
    expect(collectBountyAlertHits(board("r2", [safeCracker]), alerts, seen, false)).toHaveLength(1);
    expect(collectBountyAlertHits([], alerts, seen, false)).toEqual([]);
    expect(collectBountyAlertHits(board("r2", [safeCracker]), alerts, seen, false)).toEqual([]);
  });

  it("matches a board sent under its display name", () => {
    const seen = new Set<string>();
    const hits = collectBountyAlertHits(board("r1", [safeCracker], "The Hex"), alerts, seen, false);
    expect(hits).toHaveLength(1);
  });

  it("ignores other boards, other challenges and malformed rows", () => {
    const seen = new Set<string>();
    const other = { ...safeCracker, challenge: "/Lotus/Types/Challenges/Vania/VaniaHighKillHard" };
    expect(
      collectBountyAlertHits(
        [
          ...board("r1", [other, null, 3]),
          ...board("r1", [safeCracker], "ZarimanSyndicate"),
          "junk",
        ],
        alerts,
        seen,
        false,
      ),
    ).toEqual([]);
    expect(collectBountyAlertHits(null, alerts, seen, false)).toEqual([]);
  });
});

describe("normaliseBountyAlerts", () => {
  it("keeps well-formed rules once each", () => {
    const rules = normaliseBountyAlerts([
      { id: "a", syndicateKey: "HexSyndicate", jobKey: "challenge:X", missionType: "Survival" },
      { id: "b", syndicateKey: "The Hex", jobKey: "challenge:X" },
      { syndicateKey: "", jobKey: "challenge:Y" },
      null,
      { syndicateKey: "CetusSyndicate", jobKey: "job:/a", challengeDesc: 5 },
    ]);
    expect(rules.map((r) => r.jobKey)).toEqual(["challenge:X", "job:/a"]);
    expect(rules[1]).toMatchObject({ missionType: "Bounty" });
    expect(rules[1]?.id).toBeTruthy();
    expect(normaliseBountyAlerts("nope")).toEqual([]);
  });
});

describe("bell toggling", () => {
  it("adds a rule for an unwatched bounty and removes it again", () => {
    const watched = toggledBountyAlerts([], hex, safeCracker);
    expect(watched).toHaveLength(1);
    expect(watched[0]).toMatchObject({
      syndicateKey: "HexSyndicate",
      jobKey: "challenge:VaniaSafeCracker",
      missionType: "Survival",
      challengeDesc: "Crack 3 safes",
    });
    expect(findBountyAlert(watched, hex, safeCracker)).toBe(watched[0]);
    expect(watchedBountyCount(watched, { ...hex, jobs: [safeCracker, { type: "Capture" }] })).toBe(
      1,
    );
    expect(toggledBountyAlerts(watched, hex, safeCracker)).toEqual([]);
  });

  it("leaves the list alone for a row with no identity", () => {
    expect(toggledBountyAlerts([], hex, { type: "Capture" })).toEqual([]);
  });

  it("names a tag by its board", () => {
    expect(syndicateDisplayName("HexSyndicate")).toBe("The Hex");
    expect(syndicateDisplayName("TauFornaxSyndicate")).toBe("TauFornaxSyndicate");
  });
});
