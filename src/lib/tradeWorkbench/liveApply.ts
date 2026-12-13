interface DebouncedRunnerOptions {
  delayMs?: number;
  onPendingChange?: (pending: boolean) => void;
}

/** Runs once after the last schedule, with optional early flush or cancellation. */
export function createDebouncedRunner(run: () => void, options: DebouncedRunnerOptions = {}) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  function schedule(): void {
    const wasPending = timer !== null;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, options.delayMs ?? 300);
    if (!wasPending) options.onPendingChange?.(true);
  }

  function cancel(): void {
    if (timer === null) return;
    clearTimeout(timer);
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
