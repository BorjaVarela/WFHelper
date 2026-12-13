<script lang="ts">
  import type { MessageKey, Translator } from "../../lib/i18n.js";
  import {
    effectivePrice,
    rowBelowSalesFloor,
    rowHeldBySalesFloor,
    rowNeedsOverride,
    rowSalesFloorUnchecked,
    rowWarnings,
    type WorkbenchQueueRow,
  } from "../../lib/tradeWorkbench/queueModel.js";
  import { queueRowStatusText, type QueueRowStatus } from "../../lib/tradeWorkbench/queueTable.js";
  import type { WorkbenchDampingReason } from "../../lib/tradeWorkbench/pricingStrategies.js";
  import {
    ignoredListingsLabel,
    suggestionTooltip,
  } from "../../lib/tradeWorkbench/strategyLabels.js";

  interface Props {
    row: WorkbenchQueueRow;
    status: QueueRowStatus;
    /** Set-keep only applies to assembled-set rows. */
    canSetKeep: boolean;
    isLocked: boolean;
    isSetKept: boolean;
    spareOverride: number | null;
    t: Translator;
    onToggleSelect: (row: WorkbenchQueueRow) => void;
    onQuantity: (row: WorkbenchQueueRow, quantity: number) => void;
    onManualPrice: (row: WorkbenchQueueRow, price: number | null) => void;
    onOverride: (row: WorkbenchQueueRow) => void;
    salesFloorPercent: number;
    checkingPrice: boolean;
    salesLoading: boolean;
    onconfirmsales: (row: WorkbenchQueueRow, checked: boolean) => void;
    onToggleLock: (row: WorkbenchQueueRow) => void;
    onToggleSetKeep: (row: WorkbenchQueueRow) => void;
    onSpare: (row: WorkbenchQueueRow, spare: number | null) => void;
  }

  const {
    row,
    status,
    canSetKeep,
    isLocked,
    isSetKept,
    spareOverride,
    t,
    onToggleSelect,
    onQuantity,
    onManualPrice,
    onOverride,
    salesFloorPercent,
    checkingPrice,
    salesLoading,
    onconfirmsales,
    onToggleLock,
    onToggleSetKeep,
    onSpare,
  }: Props = $props();

  const DAMPING_KEYS: Record<WorkbenchDampingReason, MessageKey> = {
    depth: "workbench.damping.depth",
    "max-drop": "workbench.damping.max-drop",
  };

  const warnings = $derived(
    checkingPrice
      ? []
      : rowWarnings(row, salesFloorPercent).filter(
          (warning) => warning === "low-liquidity" || warning === "no-listing-data",
        ),
  );
  const needsOverride = $derived(rowNeedsOverride(row));
  const fallbackPrice = $derived(effectivePrice({ ...row, manualPrice: null }));
  // Keep the existing listed-price wording for changes in this table.
  const statusTranslator: Translator = (key, params) =>
    t(key === "workbench.status.update" ? "workbench.row.listedPriceChange" : key, params);
  const median = $derived(row.salesMedian48h == null ? null : Math.round(row.salesMedian48h));
  const ignored = $derived(row.suggestion && ignoredListingsLabel(row.suggestion.inputs, t));

  const reservationTitle = $derived(
    row.verdict.reservations
      .map((reservation) => {
        const count = reservation.params?.count;
        const label = t(reservation.reasonKey, count != null ? { count } : {});
        return `${label} (${reservation.quantity})${reservation.binding ? " *" : ""}`;
      })
      .join("\n"),
  );

  const FIELD_CLASS =
    "rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] " +
    "bg-[var(--ui-control-bg)] px-2 py-1 text-right text-sm text-text-primary outline-none " +
    "focus:border-accent-dim";

  function numberInput(event: Event): number | null {
    const value = (event.currentTarget as HTMLInputElement).value.trim();
    if (!value) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
</script>

<tr
  class="border-b border-border/60 bg-surface-card/50 [&>td]:px-2 [&>td]:py-1.5"
  data-workbench-row={row.rowId}
>
  <td>
    <input
      type="checkbox"
      checked={row.selected}
      aria-label={row.item.displayName ?? row.itemName}
      data-workbench-select
      onchange={() => onToggleSelect(row)}
    />
  </td>
  <td class="min-w-32">
    <span class="truncate font-medium">{row.item.displayName ?? row.itemName}</span>
    {#if row.rank != null}
      <span class="ml-1 opacity-70">R{row.rank}</span>
    {/if}
    {#if warnings.length}
      <div class="text-xs text-text-muted">
        {warnings.map((warning) => t(`workbench.warning.${warning}`)).join(" · ")}
      </div>
    {/if}
  </td>
  <td class="text-right" title={reservationTitle}>
    <div class="whitespace-nowrap">{row.verdict.total} / {row.verdict.safe}</div>
    {#if row.verdict.reserved > 0}
      <span
        class="whitespace-nowrap rounded bg-warning/20 px-1.5 py-0.5 text-xs text-warning"
        title={reservationTitle}
      >
        {t("workbench.row.reserved", { count: row.verdict.reserved })}
      </span>
    {/if}
  </td>
  <td class="text-right">
    <input
      class="{FIELD_CLASS} w-16"
      type="number"
      min="0"
      max={row.verdict.total}
      value={row.quantity}
      aria-label={t("browse.col.qty")}
      data-workbench-qty
      onchange={(event) => onQuantity(row, numberInput(event) ?? 0)}
    />
  </td>
  <td
    class="text-right"
    title={row.market?.spread != null
      ? t("workbench.row.spread", { spread: row.market.spread })
      : undefined}
  >
    {#if checkingPrice}
      <span class="text-text-muted">...</span>
    {:else if row.market?.lowestSell != null}
      <div>{row.market.lowestSell}p</div>
      <div class="text-xs text-text-muted">
        {t("workbench.row.liquidity", { count: row.market.activeSellers })}
      </div>
      {#if ignored}<div class="text-xs text-text-muted">{ignored}</div>{/if}
    {:else}
      <span class="text-xs text-text-muted">{t("workbench.row.noMarketData")}</span>
    {/if}
  </td>
  <td class="text-right">
    {#if salesLoading}
      <span class="text-text-muted">...</span>
    {:else if median != null}
      {median}p
    {:else if rowSalesFloorUnchecked(row, salesFloorPercent, salesLoading)}
      <span class="text-xs text-text-muted">{t("workbench.row.salesFloorUnchecked")}</span>
    {/if}
  </td>
  <td class="text-right">
    <input
      class="{FIELD_CLASS} w-20"
      type="number"
      min="1"
      aria-label={t("workbench.table.price")}
      placeholder={String(fallbackPrice ?? "")}
      value={row.manualPrice ?? ""}
      title={row.suggestion ? suggestionTooltip(row.suggestion, t) : undefined}
      data-workbench-price
      onchange={(event) => onManualPrice(row, numberInput(event))}
    />
    {#if row.suggestion?.damping}
      <div class="text-xs text-warning">{t(DAMPING_KEYS[row.suggestion.damping.reason])}</div>
    {/if}
  </td>
  <td class="min-w-28">
    <span
      data-workbench-row-status={status.kind}
      data-workbench-row-unchanged={status.kind === "unchanged" ? "" : undefined}
      data-workbench-row-change={status.kind === "update" ? "" : undefined}
      class:text-danger={status.kind === "failed"}
      class:text-warning={["held", "needs-ok", "no-price"].includes(status.kind)}
      class:text-text-muted={[
        "unticked",
        "unchanged",
        "zero-qty",
        "protected",
        "cancelled",
      ].includes(status.kind)}
      title={status.kind === "failed" ? status.error : undefined}
      >{queueRowStatusText(status, statusTranslator)}</span
    >
    {#if needsOverride}
      <label class="flex items-center gap-1 text-xs text-danger" title={reservationTitle}>
        <input
          type="checkbox"
          checked={row.overrideAcknowledged}
          onchange={() => onOverride(row)}
        />
        {t("workbench.row.override")}
      </label>
    {/if}
    {#if median != null && rowBelowSalesFloor(row, salesFloorPercent)}
      <label class="flex items-center gap-1 text-xs text-danger">
        <input
          type="checkbox"
          checked={!rowHeldBySalesFloor(row, salesFloorPercent)}
          data-workbench-confirm-sales
          onchange={(event) => onconfirmsales(row, event.currentTarget.checked)}
        />
        {t("workbench.row.confirmSales", { median })}
      </label>
    {/if}
  </td>
  <td>
    <div class="flex items-center gap-1 text-xs">
      <button
        type="button"
        class="rounded-[var(--radius-sm)] border border-border px-2 py-1 {isLocked
          ? 'bg-danger/25 text-danger'
          : 'bg-surface-hover'}"
        title={t("workbench.safety.lockHint")}
        onclick={() => onToggleLock(row)}
      >
        {t(isLocked ? "workbench.safety.locked" : "workbench.safety.lock")}
      </button>
      <!-- No placeholder: "spare"/"Reserve" clip inside the field, so the label
         lives in the tooltip and the accessible name instead. -->
      <input
        class="{FIELD_CLASS} w-16"
        type="number"
        min="0"
        aria-label={t("workbench.safety.sparePlaceholder")}
        title={t("workbench.safety.spareHint")}
        value={spareOverride ?? ""}
        onchange={(event) => onSpare(row, numberInput(event))}
      />
      {#if canSetKeep}
        <button
          type="button"
          class="rounded-[var(--radius-sm)] border border-border px-2 py-1 {isSetKept
            ? 'bg-warning/25 text-warning'
            : 'bg-surface-hover'}"
          title={t("workbench.safety.setKeepHint")}
          onclick={() => onToggleSetKeep(row)}
        >
          {t("workbench.safety.setKeep")}
        </button>
      {/if}
    </div>
  </td>
</tr>
