import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDebouncedRunner } from "../../../../src/lib/tradeWorkbench/liveApply.js";

describe("createDebouncedRunner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs once 300 ms after the last of three schedules", () => {
    const run = vi.fn();
    const runner = createDebouncedRunner(run);
    runner.schedule();
    vi.advanceTimersByTime(100);
    runner.schedule();
    vi.advanceTimersByTime(100);
    runner.schedule();
    vi.advanceTimersByTime(299);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(runner.isPending()).toBe(false);
  });

  it("cancels without running", () => {
    const run = vi.fn();
    const runner = createDebouncedRunner(run);
    runner.schedule();
    runner.cancel();
    expect(runner.isPending()).toBe(false);
    vi.advanceTimersByTime(300);
    expect(run).not.toHaveBeenCalled();
  });

  it("reports each pending transition once and clears pending before running", () => {
    const events: (boolean | string)[] = [];
    const runner = createDebouncedRunner(() => events.push("run"), {
      delayMs: 50,
      onPendingChange: (pending) => events.push(pending),
    });
    expect(runner.isPending()).toBe(false);
    runner.schedule();
    runner.schedule();
    expect(runner.isPending()).toBe(true);
    vi.advanceTimersByTime(50);
    runner.schedule();
    runner.cancel();
    runner.cancel();
    expect(events).toEqual([true, false, "run", true, false]);
  });

  it("flushes pending work immediately and only once", () => {
    const run = vi.fn();
    const runner = createDebouncedRunner(run);
    runner.schedule();
    runner.flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect(runner.isPending()).toBe(false);
    runner.flush();
    vi.advanceTimersByTime(300);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
