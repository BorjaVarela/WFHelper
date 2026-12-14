import {
  bountyAlertMatches,
  bountyJobKey,
  canonicalSyndicateKey,
  type BountyAlert,
  type BountyJobLike,
} from "../../../config/shared/bountyAlerts.js";

interface BountyGroupRef {
  syndicate: string;
  syndicateKey: string;
}

/** The saved rule a bounty row's bell stands for, if one watches it. */
export function findBountyAlert(
  alerts: readonly BountyAlert[],
  group: BountyGroupRef,
  job: BountyJobLike,
): BountyAlert | undefined {
  const jobKey = bountyJobKey(job);
  const syndicateKey = group.syndicateKey || group.syndicate;
  return alerts.find((alert) => bountyAlertMatches(alert, syndicateKey, jobKey));
}

/** The rule list after the bell is pressed: watch the bounty, or stop watching it. */
export function toggledBountyAlerts(
  alerts: readonly BountyAlert[],
  group: BountyGroupRef,
  job: BountyJobLike,
): BountyAlert[] {
  const existing = findBountyAlert(alerts, group, job);
  if (existing) return alerts.filter((alert) => alert !== existing);
  const jobKey = bountyJobKey(job);
  if (!jobKey) return [...alerts];
  const challengeDesc = typeof job.challengeDesc === "string" ? job.challengeDesc : "";
  return [
    ...alerts,
    {
      id: Math.random().toString(36).slice(2, 10),
      syndicateKey: canonicalSyndicateKey(group.syndicateKey || group.syndicate),
      jobKey,
      missionType: typeof job.type === "string" && job.type ? job.type : "Bounty",
      ...(challengeDesc ? { challengeDesc } : {}),
    },
  ];
}

/** How many of a board's current bounties a rule watches, for its header. */
export function watchedBountyCount(
  alerts: readonly BountyAlert[],
  group: BountyGroupRef & { jobs: readonly BountyJobLike[] },
): number {
  if (alerts.length === 0) return 0;
  return group.jobs.filter((job) => findBountyAlert(alerts, group, job)).length;
}
