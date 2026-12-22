import * as Application from "expo-application";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import {
  type AppRelease,
  checkForUpdate,
  isNewer,
  isStableVersion,
} from "./appUpdates";
import { updateRepository } from "./repositories/updateRepository";

const day = 24 * 60 * 60 * 1000;
// Expo Go reports its own version, which cannot be compared with Rocket releases.
const installedVersion =
  Platform.OS === "android" &&
  Application.applicationId === "com.personal.rocket"
    ? Application.nativeApplicationVersion
    : null;

export function useAppUpdates({ libraryReady }: { libraryReady: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<
    { kind: "current" } | { kind: "error"; message: string } | null
  >(null);
  const [lastResult, setLastResult] = useState<{
    lastCheckedAt: number | null;
    release: AppRelease | null;
  }>({ lastCheckedAt: null, release: null });
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const lastAttempt = useRef(0);
  const pending = useRef(false);
  const release =
    lastResult.release &&
    isStableVersion(installedVersion) &&
    isNewer(lastResult.release.version, installedVersion)
      ? lastResult.release
      : null;

  useEffect(() => {
    if (!libraryReady || !isStableVersion(installedVersion)) return;
    let active = true;
    const load = async () => {
      const saved = await updateRepository.load().catch(() => null);
      if (!active) return;
      if (saved) setDismissed(saved.dismissed);
      const check = saved?.check;
      if (check) {
        lastAttempt.current = check.attemptedAt;
        setLastResult({
          release: check.release,
          lastCheckedAt: check.lastCheckedAt,
        });
      }
      setLoaded(true);
    };
    void load();
    return () => {
      active = false;
    };
  }, [libraryReady]);

  const check = useCallback(
    async (manual: boolean) => {
      if (pending.current || !isStableVersion(installedVersion)) return;
      const now = Date.now();
      const elapsed = now - lastAttempt.current;
      if (!manual && elapsed >= 0 && elapsed < day) return;
      pending.current = true;
      lastAttempt.current = now;
      setChecking(true);
      setFeedback(null);
      try {
        const result = await checkForUpdate(installedVersion);
        let savedResult = lastResult;
        if ("error" in result) {
          if (manual) {
            setFeedback({ kind: "error", message: result.error });
          }
        } else {
          savedResult = { release: result.release, lastCheckedAt: Date.now() };
          setLastResult(savedResult);
          if (manual && !result.release) setFeedback({ kind: "current" });
        }
        await updateRepository
          .saveCheck({
            attemptedAt: now,
            ...savedResult,
          })
          .catch(() => undefined);
      } finally {
        pending.current = false;
        setChecking(false);
      }
    },
    [lastResult],
  );

  useEffect(() => {
    if (!loaded || !libraryReady) return;
    void check(false);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void check(false);
    });
    return () => subscription.remove();
  }, [loaded, libraryReady, check]);

  const dismiss = () => {
    if (!release) return;
    setDismissed((versions) => new Set(versions).add(release.version));
    void updateRepository.dismiss(release.version).catch(() => undefined);
  };

  return {
    installedVersion,
    build: installedVersion ? Application.nativeBuildVersion : null,
    supported: isStableVersion(installedVersion),
    checking: isStableVersion(installedVersion) && (!loaded || checking),
    lastCheckedAt: lastResult.lastCheckedAt,
    feedback,
    release,
    noticeVersion:
      release && !dismissed.has(release.version) ? release.version : null,
    dismiss,
    check: () => check(true),
  };
}

export type AppUpdates = ReturnType<typeof useAppUpdates>;
