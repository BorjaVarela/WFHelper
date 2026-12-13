<script module lang="ts">
  export const FIELD_CLASS =
    "rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] " +
    "bg-[var(--ui-control-bg)] px-2 py-1.5 text-sm text-text-primary outline-none " +
    "focus:border-accent-dim";
</script>

<script lang="ts">
  import { tr } from "../../lib/i18n.js";
  import {
    isMedianStrategy,
    WORKBENCH_STRATEGY_IDS,
    type WorkbenchStrategyId,
  } from "../../lib/tradeWorkbench/pricingStrategies.js";
  import { STRATEGY_KEYS } from "../../lib/tradeWorkbench/strategyLabels.js";

  interface Props {
    strategyId: WorkbenchStrategyId;
    percentOffset: number;
    averageCount: number;
    averageThreshold: number;
    marginCost: number;
    marginPercent: number;
    medianOffset: number;
    dampMinBelow: number;
    dampMaxPercent: number;
    dampMaxPlat: number;
    outlierPercentInput: number | null | undefined;
    salesFloorPercentInput: number | null | undefined;
  }

  let {
    strategyId = $bindable(),
    percentOffset = $bindable(),
    averageCount = $bindable(),
    averageThreshold = $bindable(),
    marginCost = $bindable(),
    marginPercent = $bindable(),
    medianOffset = $bindable(),
    dampMinBelow = $bindable(),
    dampMaxPercent = $bindable(),
    dampMaxPlat = $bindable(),
    outlierPercentInput = $bindable(),
    salesFloorPercentInput = $bindable(),
  }: Props = $props();

  const t = $derived($tr);

  const PRICING_FIELD_CLASS = FIELD_CLASS + " w-20 aria-[invalid=true]:border-danger!";
  const LABEL_CLASS =
    "flex flex-col gap-1 font-display text-xs uppercase tracking-[0.04em] text-text-muted";
</script>

<div class="grid gap-3 md:grid-cols-2" data-workbench-strategy>
  <fieldset
    class="flex flex-wrap content-start items-end gap-3 rounded-[var(--radius-md)] border border-border p-3"
  >
    <legend class="px-1 font-display text-xs uppercase tracking-[0.06em] text-text-secondary">
      {t("workbench.section.pricing")}
    </legend>
    <label class={LABEL_CLASS}>
      {t("workbench.strategyLabel")}
      <select class="{FIELD_CLASS} w-52" bind:value={strategyId}>
        {#each WORKBENCH_STRATEGY_IDS as id (id)}
          <option value={id}>{t(STRATEGY_KEYS[id])}</option>
        {/each}
      </select>
    </label>
    {#if strategyId === "percent-offset"}
      <label class={LABEL_CLASS}>
        {t("workbench.strategy.percentLabel")}
        <input
          class={PRICING_FIELD_CLASS}
          type="number"
          aria-invalid={!Number.isFinite(percentOffset)}
          bind:value={percentOffset}
        />
      </label>
    {:else if strategyId === "bounded-cheapest-average"}
      <label class={LABEL_CLASS}>
        {t("workbench.strategy.countLabel")}
        <input
          class={PRICING_FIELD_CLASS}
          type="number"
          min="1"
          aria-invalid={!Number.isFinite(averageCount)}
          bind:value={averageCount}
        />
      </label>
      <label class={LABEL_CLASS}>
        {t("workbench.strategy.thresholdLabel")}
        <input
          class={PRICING_FIELD_CLASS}
          type="number"
          min="0"
          aria-invalid={!Number.isFinite(averageThreshold)}
          bind:value={averageThreshold}
        />
      </label>
    {:else if strategyId === "target-margin"}
      <label class={LABEL_CLASS}>
        {t("workbench.strategy.costLabel")}
        <input
          class={PRICING_FIELD_CLASS}
          type="number"
          min="0"
          aria-invalid={!Number.isFinite(marginCost)}
          bind:value={marginCost}
        />
      </label>
      <label class={LABEL_CLASS}>
        {t("workbench.strategy.marginLabel")}
        <input
          class={PRICING_FIELD_CLASS}
          type="number"
          aria-invalid={!Number.isFinite(marginPercent)}
          bind:value={marginPercent}
        />
      </label>
    {:else if isMedianStrategy(strategyId)}
      <label class={LABEL_CLASS}>
        {t("workbench.strategy.medianOffsetLabel")}
        <input
          class={PRICING_FIELD_CLASS}
          type="number"
          step="1"
          data-workbench-median-offset
          aria-invalid={!Number.isFinite(medianOffset)}
          bind:value={medianOffset}
        />
      </label>
    {/if}
  </fieldset>

  <fieldset
    class="flex flex-wrap content-start items-end gap-3 rounded-[var(--radius-md)] border border-border p-3"
  >
    <legend class="px-1 font-display text-xs uppercase tracking-[0.06em] text-text-secondary">
      {t("workbench.damping.title")}
    </legend>
    <label class={LABEL_CLASS}>
      {t("workbench.damping.minBelow")}
      <input
        class={PRICING_FIELD_CLASS}
        type="number"
        min="0"
        aria-invalid={!Number.isFinite(dampMinBelow)}
        bind:value={dampMinBelow}
      />
    </label>
    <label class={LABEL_CLASS}>
      {t("workbench.damping.maxDropPercent")}
      <input
        class={PRICING_FIELD_CLASS}
        type="number"
        min="1"
        aria-invalid={!Number.isFinite(dampMaxPercent)}
        bind:value={dampMaxPercent}
      />
    </label>
    <label class={LABEL_CLASS}>
      {t("workbench.damping.maxDropPlat")}
      <input
        class={PRICING_FIELD_CLASS}
        type="number"
        min="1"
        aria-invalid={!Number.isFinite(dampMaxPlat)}
        bind:value={dampMaxPlat}
      />
    </label>
    <label class={LABEL_CLASS} title={t("workbench.damping.outlierPercentHint")}>
      {t("workbench.damping.outlierPercent")}
      <input
        class={PRICING_FIELD_CLASS}
        type="number"
        min="0"
        max="99"
        data-workbench-outlier-percent
        aria-invalid={!Number.isFinite(outlierPercentInput)}
        bind:value={outlierPercentInput}
      />
    </label>
    <label class={LABEL_CLASS} title={t("workbench.damping.salesFloorPercentHint")}>
      {t("workbench.damping.salesFloorPercent")}
      <input
        class={PRICING_FIELD_CLASS}
        type="number"
        min="0"
        max="100"
        data-workbench-sales-floor-percent
        aria-invalid={!Number.isFinite(salesFloorPercentInput)}
        bind:value={salesFloorPercentInput}
      />
    </label>
  </fieldset>
</div>
