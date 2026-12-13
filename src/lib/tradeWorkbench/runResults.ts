import type {
  WorkbenchRowProgress,
  WorkbenchRunProgress,
} from "../../../config/shared/tradeWorkbenchTypes.js";
import type { WorkbenchQueueRow } from "./queueModel.js";

export function untickPlacedRows<T extends Pick<WorkbenchQueueRow, "rowId" | "selected">>(
  rows: T[],
  runRows: readonly WorkbenchRowProgress[],
): T[] {
  const placed = new Set(runRows.filter((row) => row.status === "done").map((row) => row.rowId));
  if (!rows.some((row) => row.selected && placed.has(row.rowId))) return rows;
  return rows.map((row) =>
    row.selected && placed.has(row.rowId) ? { ...row, selected: false } : row,
  );
}

export function summarizeRun(run: WorkbenchRunProgress) {
  const counts = { placed: 0, failed: 0, cancelled: 0, pending: 0 };
  for (const { status } of run.rows) {
    switch (status) {
      case "done":
        counts.placed++;
        break;
      case "failed":
      case "blocked":
        counts.failed++;
        break;
      case "cancelled":
        counts.cancelled++;
        break;
      case "pending":
      case "in-flight":
        counts.pending++;
        break;
    }
  }
  return {
    ...counts,
    total: run.rows.length,
    finished: run.finishedAt != null,
    stopReason: run.stopReason,
  };
}
