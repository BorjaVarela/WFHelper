<script lang="ts">
  import type { Translator } from "../../lib/i18n.js";
  import { setRootOf } from "../../lib/inventory/fullSets.js";
  import type { InventorySafetySettings } from "../../lib/inventory/safetyRules.js";
  import {
    rowSafetyKey,
    type WorkbenchQueueRow as QueueRow,
  } from "../../lib/tradeWorkbench/queueModel.js";
  import WorkbenchQueueRow from "./WorkbenchQueueRow.svelte";

  interface Props {
    totalCount: number;
    queueSummary: string;
    visibleRows: readonly QueueRow[];
    ordersReady: boolean;
    inventorySafety: InventorySafetySettings;
    t: Translator;
    toggleSelect: (row: QueueRow) => void;
    changeQuantity: (row: QueueRow, quantity: number) => void;
    changeManualPrice: (row: QueueRow, price: number | null) => void;
    acknowledgeOverride: (row: QueueRow) => void;
    salesFloorPercent: number;
    checkingPriceIds: ReadonlySet<string>;
    salesLoading: (row: QueueRow) => boolean;
    confirmSalesFloor: (row: QueueRow, checked: boolean) => void;
    changeLock: (row: QueueRow) => void;
    changeSetKeep: (row: QueueRow) => void;
    changeSpare: (row: QueueRow, spare: number | null) => void;
  }

  const {
    totalCount,
    queueSummary,
    visibleRows,
    ordersReady,
    inventorySafety,
    t,
    toggleSelect,
    changeQuantity,
    changeManualPrice,
    acknowledgeOverride,
    salesFloorPercent,
    checkingPriceIds,
    salesLoading,
    confirmSalesFloor,
    changeLock,
    changeSetKeep,
    changeSpare,
  }: Props = $props();
</script>

{#if totalCount === 0}
  <p class="py-6 text-center text-sm text-text-muted" data-workbench-empty>
    {t("workbench.queueEmpty")}
  </p>
{:else}
  <div class="text-xs text-text-muted">
    {queueSummary}
  </div>
  <div class="grid gap-1" data-workbench-queue>
    {#each visibleRows as row (row.rowId)}
      <WorkbenchQueueRow
        {row}
        {ordersReady}
        canSetKeep={row.item.inventoryGroup === "full_sets"}
        isLocked={inventorySafety.locks.includes(rowSafetyKey(row))}
        isSetKept={inventorySafety.setKeep.includes(setRootOf(row.item.internalName))}
        spareOverride={inventorySafety.spares[rowSafetyKey(row)] ?? null}
        {t}
        onToggleSelect={toggleSelect}
        onQuantity={changeQuantity}
        onManualPrice={changeManualPrice}
        onOverride={acknowledgeOverride}
        {salesFloorPercent}
        checkingPrice={checkingPriceIds.has(row.rowId)}
        salesLoading={salesLoading(row)}
        onconfirmsales={confirmSalesFloor}
        onToggleLock={changeLock}
        onToggleSetKeep={changeSetKeep}
        onSpare={changeSpare}
      />
    {/each}
  </div>
{/if}
