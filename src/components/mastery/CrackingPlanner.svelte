<script lang="ts">
  import { onMount } from "svelte";
  import { stripQuantityPrefix } from "../../../config/shared/quantityPrefix.js";
  import { parseIsoDate, timeToStrict } from "../../lib/format.js";
  import { tr, type MessageKey } from "../../lib/i18n.js";
  import { foundryBuildProducts } from "../../lib/inventory/foundryResources.js";
  import { itemLabel } from "../../lib/itemLabel.js";
  import { buildMasteryLookup } from "../../lib/masteryLookup.js";
  import type { PlannedItem } from "../../lib/masteryPlanner.js";
  import { crackingFissuresForEra } from "../../lib/relic/crackingFissures.js";
  import { buildCrackingPlan } from "../../lib/relic/crackingPlan.js";
  import { fissureTierClass } from "../../lib/relic/relicConstants.js";
  import { formatNeedChance, varziaRelicKeysFromWorldState } from "../../lib/relic/relicNeed.js";
  import type { RewardNeedContext } from "../../lib/relic/rewardNeed.js";
  import { clockStore } from "../../lib/timers.js";
  import { mountWorldPolling } from "../../lib/world/useWorldView.js";
  import { worldLabel } from "../../lib/world/worldLabels.js";
  import { foundryData, inventoryData, parsedItems, wfmItems } from "../../stores/data.js";
  import { inventorySafetyContext } from "../../stores/inventorySafety.js";
  import { masteryData } from "../../stores/mastery.js";
  import { openRelicDetailed } from "../../stores/modals.js";
  import { relicDb, relicOwnedCounts, relicViewState } from "../../stores/relics.js";
  import { worldData, worldLabels } from "../../stores/world.js";
  import type { RelicReward } from "../../types/relics.js";

  let { items }: { items: PlannedItem[] } = $props();
  type Plan = ReturnType<typeof buildCrackingPlan>;
  type Era = Plan["owned"][number] | Plan["notOwned"][number];

  let expanded = $state(false);
  const now = clockStore(1000);
  onMount(mountWorldPolling);

  // Match the Relics view's parsed inventory lookup for Prime rewards.
  function rewardName(name: string) {
    return stripQuantityPrefix(name)
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/ blueprint$/, "");
  }

  const owned = $derived.by(() => {
    const refs: Record<string, true> = Object.create(null);
    const names: Record<string, true> = Object.create(null);
    for (const item of $parsedItems) {
      if ((item.amount ?? 1) <= 0) continue;
      if (item.internalName) refs[item.internalName] = true;
      if (item.name) names[rewardName(item.name)] = true;
    }
    return { refs, names };
  });
  const refsBySlug = $derived.by(() => {
    const refs: Record<string, string> = Object.create(null);
    for (const entry of Object.values($wfmItems)) {
      const slug = entry?.url_name?.trim().toLowerCase();
      const ref = entry?.gameRef?.trim();
      if (slug && ref) refs[slug] ??= ref;
    }
    return refs;
  });

  function gameRef(reward: RelicReward) {
    return refsBySlug[reward.urlName?.trim().toLowerCase() ?? ""] ?? "";
  }

  const context: RewardNeedContext = $derived({
    safety: $inventorySafetyContext,
    building: foundryBuildProducts($foundryData),
    mastery: buildMasteryLookup($masteryData).byUniqueName,
    uniqueNameOf: (reward) => reward.uniqueName?.trim() || gameRef(reward) || null,
    ownedByName: (reward) =>
      Boolean(owned.refs[gameRef(reward)] || owned.names[rewardName(reward.name)]),
  });
  const squadSize = $derived($relicViewState.squadSize);
  const varziaKeys = $derived($relicDb && varziaRelicKeysFromWorldState($relicDb, $worldData));
  const plan = $derived(
    $relicDb && items.length && $inventoryData
      ? buildCrackingPlan(
          items,
          $relicDb,
          $relicOwnedCounts,
          context,
          varziaKeys ?? undefined,
          squadSize,
        )
      : null,
  );
  const count = $derived(plan?.notOwned.reduce((sum, group) => sum + group.rows.length, 0) ?? 0);
</script>

{#snippet eraGroup(group: Era, secondary: boolean)}
  {@const tier = fissureTierClass(group.era)}
  {@const fissures = crackingFissuresForEra($worldData?.fissures, group.era, $now)}
  <div
    class="grid min-w-0 gap-1.5"
    data-testid="cracking-era"
    data-era={group.era}
    data-owned={!secondary}
  >
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h4
        class="world-badge-{tier} rounded-[var(--radius-sm)] px-2 py-0.5 text-xs font-bold uppercase tracking-[0.06em]"
      >
        {$tr(`relics.tier.${tier}` as MessageKey)}
      </h4>
      {#each fissures as f}
        <span
          class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs"
          data-testid="cracking-fissure"
          data-fissure-tier={fissureTierClass(f.tier)}
        >
          {#if fissureTierClass(f.tier) === "omnia"}
            <span class="world-badge-omnia rounded-sm px-1">{$tr("relics.tier.omnia")}</span>
          {/if}
          <strong class="text-text-primary"
            >{worldLabel($worldLabels, f.missionType) || $tr("common.mission")}</strong
          >
          {#if f.isHard}
            <span
              class="rounded-sm bg-warning/20 px-1 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.06em] text-warning"
              title={$tr("common.steelPath")}>{$tr("world.spBadge")}</span
            >
          {/if}
          <span class="text-text-secondary"
            >{worldLabel($worldLabels, f.node) || $tr("common.unknown")}</span
          >
          <span class="shrink-0 font-display tabular-nums text-text-primary"
            >{timeToStrict(parseIsoDate(f.expiry), $now)}</span
          >
        </span>
      {:else}
        <span class="text-xs text-text-muted" data-testid="cracking-no-fissures"
          >{$tr("world.noFissuresAny")}</span
        >
      {/each}
    </div>
    {#each group.rows as row (row.group.key)}
      <button
        type="button"
        data-testid="cracking-relic"
        data-relic-key={row.group.key}
        class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1.5 text-left text-xs hover:border-accent-dim"
        class:opacity-75={secondary}
        onclick={() => openRelicDetailed(row.group)}
      >
        <span class="grid min-w-32 gap-0.5">
          <strong class="font-display text-sm text-text-primary">{row.group.name}</strong>
          {#if "copies" in row}
            <span class="flex flex-wrap gap-x-2 tabular-nums text-text-muted">
              {#each row.copies as copy}
                <span>{$tr(`relics.quality.${copy.quality}`)} ×{copy.count}</span>
              {/each}
            </span>
          {/if}
        </span>
        <span class="grid flex-1 basis-56 gap-0.5 text-text-secondary">
          {#each row.parts as { part, item }}
            <span>{itemLabel(part)} <span class="text-text-muted">→ {itemLabel(item)}</span></span>
          {/each}
        </span>
        {#if row.partCount > 1}
          <span class="text-text-secondary"
            >{$tr("mastery.planner.cracking.parts", { count: row.partCount })}</span
          >
        {/if}
        {#if row.needLevel && row.needChance != null}
          {@const quality = $tr(`relics.quality.${row.quality}`)}
          {@const tooltip = `${quality} · ${$tr("relics.need.tooltip", { n: squadSize })}`}
          <span
            class="relic-status-tag"
            title={varziaKeys ? tooltip : `${tooltip} ${$tr("relics.need.varziaUnknown")}`}
          >
            {$tr(`relics.need.${row.needLevel}`)} · {formatNeedChance(row.needChance)}
          </span>
        {/if}
      </button>
    {/each}
  </div>
{/snippet}

<section
  class="mt-3 grid gap-3 rounded-[var(--radius-lg)] border border-[var(--ui-panel-border)] bg-[var(--ui-panel-bg)] p-3 text-xs text-text-muted"
  data-testid="cracking-planner"
>
  <h3 class="font-display text-sm font-semibold text-text-secondary">
    {$tr("mastery.planner.cracking.title")}
  </h3>
  {#if !items.length}
    <p data-testid="cracking-no-pins">{$tr("mastery.planner.cracking.noPins")}</p>
  {:else if !$inventoryData}
    <p data-testid="cracking-no-inventory">{$tr("mastery.planner.cracking.noInventory")}</p>
  {:else if !plan}
    <p data-testid="cracking-loading">{$tr("common.loading")}</p>
  {:else if !plan.hasMissingRelicParts}
    <p data-testid="cracking-no-parts">{$tr("mastery.planner.cracking.noParts")}</p>
  {:else}
    {#each plan.owned as group (group.era)}
      {@render eraGroup(group, false)}
    {:else}
      <p data-testid="cracking-no-owned">{$tr("mastery.planner.cracking.noOwned")}</p>
    {/each}
    {#if count}
      <button
        type="button"
        class="justify-self-start rounded-[var(--radius-sm)] border border-[var(--border)] px-1.5 py-0.5 text-text-secondary hover:border-accent-dim hover:text-accent"
        data-testid="cracking-not-owned-toggle"
        aria-expanded={expanded}
        onclick={() => (expanded = !expanded)}
      >
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
        {$tr("mastery.planner.cracking.notOwned", { count })}
      </button>
      {#if expanded}
        {#each plan.notOwned as group (group.era)}
          {@render eraGroup(group, true)}
        {/each}
      {/if}
    {/if}
  {/if}
</section>

<style>
  .relic-status-tag {
    width: fit-content;
    border: 1px solid color-mix(in oklab, var(--info) 44%, transparent);
    border-radius: var(--radius-sm);
    background: color-mix(in oklab, var(--info) 14%, transparent);
    color: color-mix(in oklab, var(--info) 84%, white);
    padding: 0.08rem 0.32rem;
    font-family: var(--font-display);
    font-size: 0.62rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    line-height: 1.2;
  }
</style>
