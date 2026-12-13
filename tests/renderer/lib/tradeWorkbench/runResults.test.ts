import { describe, expect, it } from "vitest";

import { summarizeRun, untickPlacedRows } from "../../../../src/lib/tradeWorkbench/runResults.js";
import type {
  WorkbenchRowProgress,
  WorkbenchRunProgress,
} from "../../../../config/shared/tradeWorkbenchTypes.js";

const statuses: WorkbenchRowProgress["status"][] = [
  "done",
  "failed",
  "blocked",
  "cancelled",
  "pending",
  "in-flight",
];
const run: WorkbenchRunProgress = {
  planId: "plan",
  startedAt: 1,
  rows: statuses.map((status) => ({ rowId: status, itemName: status, status })),
};

describe("untickPlacedRows", () => {
  it("unticks only placed rows and preserves every other row for retry", () => {
    const rows = ["outside", ...statuses].map((rowId) => ({
      rowId,
      selected: true,
      quantity: 3,
      manualPrice: 17,
    }));
    const next = untickPlacedRows(rows, run.rows);
    expect(next[1]).toEqual({ ...rows[1], selected: false });
    expect(rows[1].selected).toBe(true);
    rows.forEach((row, index) => {
      if (row.rowId === "done") return;
      expect(next[index]).toBe(row);
      expect(row).toMatchObject({ selected: true, quantity: 3, manualPrice: 17 });
    });
    expect(untickPlacedRows(next, run.rows)).toBe(next);
    expect(untickPlacedRows(rows, [])).toBe(rows);
  });
});

describe("summarizeRun", () => {
  it("counts blocked as failed and in-flight as pending", () => {
    expect(summarizeRun(run)).toStrictEqual({
      placed: 1,
      failed: 2,
      cancelled: 1,
      pending: 2,
      total: 6,
      finished: false,
      stopReason: undefined,
    });
  });

  it("reports completion from the finish timestamp and preserves the stop reason", () => {
    expect(summarizeRun({ ...run, finishedAt: 2, stopReason: "order-limit" })).toMatchObject({
      finished: true,
      stopReason: "order-limit",
    });
  });
});
