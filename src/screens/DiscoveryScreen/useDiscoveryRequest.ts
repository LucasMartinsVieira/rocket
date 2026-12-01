import { useEffect, useState } from "react";
import type { DiscoveryResponse } from "../../discovery";

export function useDiscoveryRequest<T>(
  load: (signal: AbortSignal) => Promise<DiscoveryResponse<T>>,
) {
  const [result, setResult] = useState<DiscoveryResponse<T> | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: A retry reloads the same request.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void load(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setResult(response);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, load]);

  return {
    result,
    error,
    loading,
    retry: () => setAttempt((value) => value + 1),
  };
}
