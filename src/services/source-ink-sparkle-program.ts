/** Source factory's process-wide asynchronous, one-attempt shader cache.
 * Compilation continues after subscribers leave; publication only reaches live
 * subscribers. A failure keeps the program absent and reports once. */
export function createSourceSparkleProgram<T>(
  compile: () => T | null,
  onError: (error: unknown) => void,
) {
  let program: T | null = null,
    started = false;
  const listeners = new Set<() => void>();
  const initialize = () => {
    if (started) return;
    started = true;
    void Promise.resolve().then(() => {
      try {
        program = compile();
        if (!program) onError(new Error('RuntimeEffect.Make returned null'));
      } catch (error) {
        program = null;
        onError(error);
      }
      for (const listener of listeners) listener();
    });
  };
  return {
    initialize,
    getSnapshot: () => program,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      initialize();
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
