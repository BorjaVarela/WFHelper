import { describe, expect, it } from "vitest";

import {
  applyBountyAlertChange,
  bountyJobKey,
  collectBountyAlertHits,
  createBountyAlertMemory,
  formatBountyAlertBody,
  normaliseBountyAlerts,
  normaliseChallengeName,
  syndicateDisplayName,
  type BountyAlert,
} from "../../config/shared/bountyAlerts";
import {
  bountyAlertChangeFor,
  findBountyAlert,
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
  const NOW = Date.parse("2026-12-14T12:00:00.000Z");
  const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
  const alerts: BountyAlert[] = [
    {
      id: "a",
      syndicateKey: "HexSyndicate",
      jobKey: "challenge:VaniaSafeCracker",
      missionType: "Survival",
    },
  ];
  const board = (expiry: unknown, jobs: unknown[], syndicateKey = "HexSyndicate") => [
    { syndicate: "The Hex", syndicateKey, expiry, jobs },
  ];

  it("primes a board on its first poll, then rings once per rotation", () => {
    const memory = createBountyAlertMemory();
    expect(collectBountyAlertHits(board(at(60), [safeCracker]), alerts, memory, NOW)).toEqual([]);
    expect(collectBountyAlertHits(board(at(60), [safeCracker]), alerts, memory, NOW)).toEqual([]);
    const hits = collectBountyAlertHits(
      board(at(210), [safeCracker]),
      alerts,
      memory,
      NOW + 61 * 60_000,
    );
    expect(hits).toHaveLength(1);
    expect(formatBountyAlertBody(hits[0]!)).toBe("The Hex: Survival 95-100 - Crack 3 safes");
    expect(
      collectBountyAlertHits(board(at(210), [safeCracker]), alerts, memory, NOW + 62 * 60_000),
    ).toEqual([]);
  });

  it("primes a board that was missing at startup instead of ringing for it", () => {
    const memory = createBountyAlertMemory();
    // The oracle was down: the poll succeeded without the Hex board.
    expect(collectBountyAlertHits([], alerts, memory, NOW)).toEqual([]);
    expect(collectBountyAlertHits(board(at(60), [safeCracker]), alerts, memory, NOW)).toEqual([]);
    // A genuine rotation after that rings.
    expect(
      collectBountyAlertHits(board(at(210), [safeCracker]), alerts, memory, NOW + 61 * 60_000),
    ).toHaveLength(1);
  });

  it("does not ring again when a board drops out and comes back", () => {
    const memory = createBountyAlertMemory();
    collectBountyAlertHits(board(at(60), []), alerts, memory, NOW);
    expect(collectBountyAlertHits(board(at(60), [safeCracker]), alerts, memory, NOW)).toHaveLength(
      1,
    );
    expect(collectBountyAlertHits([], alerts, memory, NOW)).toEqual([]);
    expect(collectBountyAlertHits(board(at(60), [safeCracker]), alerts, memory, NOW)).toEqual([]);
  });

  it("skips boards without a future expiry, and forgets ended rotations", () => {
    const memory = createBountyAlertMemory();
    collectBountyAlertHits(board(at(60), []), alerts, memory, NOW);
    for (const expiry of [undefined, "", "soon", at(0), at(-5)]) {
      expect(collectBountyAlertHits(board(expiry, [safeCracker]), alerts, memory, NOW)).toEqual([]);
    }
    expect(memory.seen.size).toBe(0);
    collectBountyAlertHits(board(at(60), [safeCracker]), alerts, memory, NOW);
    expect(memory.seen.size).toBe(1);
    collectBountyAlertHits([], alerts, memory, NOW + 60 * 60_000);
    expect(memory.seen.size).toBe(0);
  });

  it("matches a board sent under its display name", () => {
    const memory = createBountyAlertMemory();
    collectBountyAlertHits(board(at(60), [], "The Hex"), alerts, memory, NOW);
    const hits = collectBountyAlertHits(
      board(at(60), [safeCracker], "The Hex"),
      alerts,
      memory,
      NOW,
    );
    expect(hits).toHaveLength(1);
  });

  it("ignores other boards, other challenges and malformed rows", () => {
    const memory = createBountyAlertMemory();
    const other = { ...safeCracker, challenge: "/Lotus/Types/Challenges/Vania/VaniaHighKillHard" };
    const boards = () => [
      ...board(at(60), [other, null, 3]),
      ...board(at(60), [safeCracker], "ZarimanSyndicate"),
      "junk",
    ];
    collectBountyAlertHits(board(at(60), []), alerts, memory, NOW);
    collectBountyAlertHits(board(at(60), [], "ZarimanSyndicate"), alerts, memory, NOW);
    expect(collectBountyAlertHits(boards(), alerts, memory, NOW)).toEqual([]);
    expect(collectBountyAlertHits(null, alerts, memory, NOW)).toEqual([]);
  });

  it("names a free-roam job by its title when one is known", () => {
    const memory = createBountyAlertMemory();
    const capture = {
      type: "Capture Bounty",
      jobType: "/Lotus/Types/Gameplay/Eidolon/Jobs/CaptureBountyCapTwo",
      enemyLevels: [5, 15],
    };
    const rules: BountyAlert[] = [
      {
        id: "c",
        syndicateKey: "CetusSyndicate",
        jobKey: `job:${capture.jobType}`,
        missionType: "Capture Bounty",
      },
    ];
    const ostrons = (expiry: string, jobs: unknown[]) => [
      { syndicate: "Ostrons", syndicateKey: "CetusSyndicate", expiry, jobs },
    ];
    collectBountyAlertHits(ostrons(at(60), []), rules, memory, NOW);
    const [hit] = collectBountyAlertHits(ostrons(at(60), [capture]), rules, memory, NOW);
    expect(formatBountyAlertBody(hit!, () => "Spy Catcher")).toBe("Ostrons: Spy Catcher 5-15");
    expect(formatBountyAlertBody(hit!)).toBe("Ostrons: Capture Bounty 5-15");
  });
});

describe("applyBountyAlertChange", () => {
  const change = {
    watch: true,
    syndicateKey: "The Hex",
    jobKey: "challenge:X",
    missionType: "Survival",
  };

  it("adds once, removes by identity, and ignores malformed changes", () => {
    const one = applyBountyAlertChange([], change);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ syndicateKey: "HexSyndicate", jobKey: "challenge:X" });
    expect(applyBountyAlertChange(one, change)).toEqual(one);
    expect(
      applyBountyAlertChange(one, {
        watch: false,
        syndicateKey: "HexSyndicate",
        jobKey: "challenge:X",
      }),
    ).toEqual([]);
    for (const bad of [
      null,
      "x",
      { watch: "yes", syndicateKey: "a", jobKey: "b" },
      { watch: true },
    ]) {
      expect(applyBountyAlertChange(one, bad)).toEqual(one);
    }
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
  it("asks to watch an unwatched bounty and to stop watching a watched one", () => {
    const change = bountyAlertChangeFor([], hex, safeCracker);
    expect(change).toEqual({
      watch: true,
      syndicateKey: "HexSyndicate",
      jobKey: "challenge:VaniaSafeCracker",
      missionType: "Survival",
      challengeDesc: "Crack 3 safes",
    });
    const watched = applyBountyAlertChange([], change);
    expect(findBountyAlert(watched, hex, safeCracker)).toBe(watched[0]);
    expect(watchedBountyCount(watched, { ...hex, jobs: [safeCracker, { type: "Capture" }] })).toBe(
      1,
    );
    expect(bountyAlertChangeFor(watched, hex, safeCracker)).toEqual({
      watch: false,
      syndicateKey: "HexSyndicate",
      jobKey: "challenge:VaniaSafeCracker",
    });
  });

  it("keeps a free-roam job's path so the list can name it", () => {
    const job = {
      type: "Capture Bounty",
      jobType: "/Lotus/Types/Gameplay/Eidolon/Jobs/CaptureBountyCapOne",
    };
    expect(
      bountyAlertChangeFor([], { syndicate: "Ostrons", syndicateKey: "CetusSyndicate" }, job),
    ).toMatchObject({
      jobType: job.jobType,
    });
  });

  it("has nothing to send for a row with no identity", () => {
    expect(bountyAlertChangeFor([], hex, { type: "Capture" })).toBeNull();
  });

  it("names a tag by its board", () => {
    expect(syndicateDisplayName("HexSyndicate")).toBe("The Hex");
    expect(syndicateDisplayName("TauFornaxSyndicate")).toBe("TauFornaxSyndicate");
  });
});
