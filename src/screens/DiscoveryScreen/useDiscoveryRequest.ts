import { useEffect, useState } from "react";
import type { DiscoveryResponse } from "../../discovery";

export function useDiscoveryRequest<T>(
  load: ((signal: AbortSignal) => Promise<DiscoveryResponse<T>>) | null,
) {
  const [state, setState] = useState<{
    load: typeof load;
    result: DiscoveryResponse<T> | null;
    error: string | null;
    loading: boolean;
  }>({ load, result: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: A retry reloads the same request.
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    setState((previous) => ({
      load,
      result: previous.load === load ? previous.result : null,
      error: null,
      loading: true,
    }));
    void load(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted)
          setState({ load, result: response, error: null, loading: false });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setState((previous) => ({
            ...previous,
            error:
              cause instanceof Error ? cause.message : "Couldn’t load results.",
            loading: false,
          }));
      });
    return () => controller.abort();
  }, [attempt, load]);

  return {
    result: state.load === load ? state.result : null,
    error: state.load === load ? state.error : null,
    loading: load !== null && (state.load !== load || state.loading),
    retry: () => setAttempt((value) => value + 1),
  };
}
