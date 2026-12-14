/** A watched bounty: the bell on a bounty row saves one, and main rings when a
 *  rotation brings a bounty with the same identity back. */
export interface BountyAlert {
  id: string;
  /** World-state tag, e.g. HexSyndicate, whatever name the row arrived under. */
  syndicateKey: string;
  /** What makes two bounties "the same one" across rotations; see bountyJobKey. */
  jobKey: string;
  /** English mission and challenge text at the time it was saved, for the list. */
  missionType: string;
  challengeDesc?: string;
}

export interface BountyJobLike {
  type?: unknown;
  jobType?: unknown;
  challenge?: unknown;
  challengeDesc?: unknown;
  enemyLevels?: unknown;
}

const SYNDICATE_TAGS: Record<string, string> = {
  Ostrons: "CetusSyndicate",
  "Solaris United": "SolarisSyndicate",
  Entrati: "EntratiSyndicate",
  "The Holdfasts": "ZarimanSyndicate",
  "The Hex": "HexSyndicate",
  Cavia: "EntratiLabSyndicate",
};

/** World-state groups name a syndicate by tag or by display name, and both spell
 *  the same bounty board; callers key their own tables off the tag this returns. */
export function canonicalSyndicateKey(syndicate: string): string {
  return SYNDICATE_TAGS[syndicate] ?? syndicate;
}

/** The board's English display name for a tag; the renderer's label map localises it. */
export function syndicateDisplayName(syndicateKey: string): string {
  for (const [name, tag] of Object.entries(SYNDICATE_TAGS)) {
    if (tag === syndicateKey) return name;
  }
  return syndicateKey;
}

/** The game's own normalisation (GenerateChallengeMissions): a challenge minus its
 *  difficulty, so the Easy and Hard safe-cracker bounties count as one. */
export function normaliseChallengeName(challengePath: string): string {
  const tail = challengePath.split("/").pop() ?? "";
  for (const marker of ["Easy", "VeryHard", "Hard", "Normal", "Challenge"]) {
    const at = tail.indexOf(marker);
    if (at > 0) return tail.slice(0, at);
  }
  return tail;
}

/** A seed bounty is its challenge, wherever and at whatever tier it rolls; a
 *  free-roam bounty is its job. Null when the row carries neither. */
export function bountyJobKey(job: BountyJobLike): string | null {
  if (typeof job.challenge === "string" && job.challenge) {
    const name = normaliseChallengeName(job.challenge);
    if (name) return `challenge:${name}`;
  }
  if (typeof job.jobType === "string" && job.jobType) return `job:${job.jobType}`;
  return null;
}

export function bountyAlertMatches(
  alert: Pick<BountyAlert, "syndicateKey" | "jobKey">,
  syndicateKey: string,
  jobKey: string | null,
): boolean {
  return (
    jobKey !== null &&
    alert.jobKey === jobKey &&
    canonicalSyndicateKey(alert.syndicateKey) === canonicalSyndicateKey(syndicateKey)
  );
}

interface BountyAlertHit {
  syndicate: string;
  missionType: string;
  challengeDesc?: string;
  enemyLevels: [number, number];
}

interface BountyGroupLike {
  syndicate?: unknown;
  syndicateKey?: unknown;
  expiry?: unknown;
  jobs?: unknown;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function levels(value: unknown): [number, number] {
  if (!Array.isArray(value)) return [0, 0];
  return [Number(value[0]) || 0, Number(value[1]) || 0];
}

/**
 * Bounties a rule watches that this poll shows for the first time.
 *
 * `seen` holds every bounty already shown this session, keyed by board,
 * rotation and identity, and is updated in place. A poll that drops a board
 * and a later one that brings it back do not ring twice for one rotation, and
 * the first poll only primes it, so starting the app never rings for what is
 * already up.
 */
export function collectBountyAlertHits(
  bounties: unknown,
  alerts: readonly BountyAlert[],
  seen: Set<string>,
  prime: boolean,
): BountyAlertHit[] {
  const hits: BountyAlertHit[] = [];
  if (!Array.isArray(bounties)) return hits;
  for (const raw of bounties) {
    if (!raw || typeof raw !== "object") continue;
    const group = raw as BountyGroupLike;
    const syndicateKey = canonicalSyndicateKey(text(group.syndicateKey) || text(group.syndicate));
    if (!syndicateKey || !Array.isArray(group.jobs)) continue;
    const rotation = text(group.expiry);
    for (const rawJob of group.jobs) {
      if (!rawJob || typeof rawJob !== "object") continue;
      const job = rawJob as BountyJobLike;
      const jobKey = bountyJobKey(job);
      if (!jobKey) continue;
      const seenKey = `${syndicateKey}|${rotation}|${jobKey}`;
      if (seen.has(seenKey)) continue;
      seen.add(seenKey);
      if (prime) continue;
      if (!alerts.some((alert) => bountyAlertMatches(alert, syndicateKey, jobKey))) continue;
      const challengeDesc = text(job.challengeDesc);
      hits.push({
        syndicate: text(group.syndicate) || syndicateKey,
        missionType: text(job.type) || "Bounty",
        ...(challengeDesc ? { challengeDesc } : {}),
        enemyLevels: levels(job.enemyLevels),
      });
    }
  }
  return hits;
}

export function formatBountyAlertBody(hit: BountyAlertHit): string {
  const [lo, hi] = hit.enemyLevels;
  const range = lo || hi ? ` ${lo}-${hi}` : "";
  const desc = hit.challengeDesc ? ` - ${hit.challengeDesc}` : "";
  return `${hit.syndicate}: ${hit.missionType}${range}${desc}`;
}

/** Saved rules are user data from disk: keep the well-formed ones, one per bounty. */
export function normaliseBountyAlerts(value: unknown): BountyAlert[] {
  if (!Array.isArray(value)) return [];
  const out: BountyAlert[] = [];
  const keys = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const syndicateKey = text(r.syndicateKey);
    const jobKey = text(r.jobKey);
    if (!syndicateKey || !jobKey) continue;
    const dedupe = `${canonicalSyndicateKey(syndicateKey)}|${jobKey}`;
    if (keys.has(dedupe)) continue;
    keys.add(dedupe);
    const challengeDesc = text(r.challengeDesc);
    out.push({
      id: text(r.id) || Math.random().toString(36).slice(2, 10),
      syndicateKey,
      jobKey,
      missionType: text(r.missionType) || "Bounty",
      ...(challengeDesc ? { challengeDesc } : {}),
    });
  }
  return out;
}
