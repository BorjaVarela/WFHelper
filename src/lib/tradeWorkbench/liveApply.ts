type Timer = ReturnType<typeof globalThis.setTimeout>;

interface DebouncedRunnerOptions {
  delayMs?: number;
  onPendingChange?: (pending: boolean) => void;
  setTimer?: (callback: () => void, delayMs: number) => Timer;
  clearTimer?: (timer: Timer) => void;
}

/** Runs once after the last schedule, with optional early flush or cancellation. */
export function createDebouncedRunner(run: () => void, options: DebouncedRunnerOptions = {}) {
  const setTimer = options.setTimer ?? globalThis.setTimeout;
  const clearTimer = options.clearTimer ?? globalThis.clearTimeout;
  let timer: Timer | null = null;

  function schedule(): void {
    const wasPending = timer !== null;
    if (timer !== null) clearTimer(timer);
    timer = setTimer(flush, options.delayMs ?? 300);
    if (!wasPending) options.onPendingChange?.(true);
  }

  function cancel(): void {
    if (timer === null) return;
    clearTimer(timer);
    timer = null;
    options.onPendingChange?.(false);
  }

  function flush(): void {
    if (timer === null) return;
    cancel();
    run();
  }

  return { schedule, cancel, flush, isPending: () => timer !== null };
}
