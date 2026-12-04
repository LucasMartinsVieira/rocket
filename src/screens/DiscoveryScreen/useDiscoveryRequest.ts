import { useEffect, useState } from "react";
import type { DiscoveryResponse } from "../../discovery";

export function useDiscoveryRequest<T>(
  load: (signal: AbortSignal) => Promise<DiscoveryResponse<T>>,
) {
  const [state, setState] = useState<{
    load: typeof load;
    result: DiscoveryResponse<T> | null;
    error: boolean;
    loading: boolean;
  }>({ load, result: null, error: false, loading: true });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: A retry reloads the same request.
  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({
      load,
      result: previous.load === load ? previous.result : null,
      error: false,
      loading: true,
    }));
    void load(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted)
          setState({ load, result: response, error: false, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState((previous) => ({
            ...previous,
            error: true,
            loading: false,
          }));
      });
    return () => controller.abort();
  }, [attempt, load]);

  return {
    result: state.load === load ? state.result : null,
    error: state.load === load && state.error,
    loading: state.load !== load || state.loading,
    retry: () => setAttempt((value) => value + 1),
  };
}
