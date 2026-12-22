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
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const lastAttempt = useRef(0);
  const pending = useRef(false);

  useEffect(() => {
    if (!libraryReady || !isStableVersion(installedVersion)) return;
    let active = true;
    const load = async () => {
      const saved = await updateRepository.load().catch(() => null);
      if (!active) return;
      setDismissed(saved?.dismissed ?? null);
      const check = saved?.check;
      setLastCheckedAt(check?.lastCheckedAt ?? null);
      const now = Date.now();
      if (check && check.attemptedAt <= now && now - check.attemptedAt < day) {
        lastAttempt.current = check.attemptedAt;
        if (check.release && isNewer(check.release.version, installedVersion)) {
          setRelease(check.release);
        }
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
      if (!manual) setRelease(null);
      try {
        const result = await checkForUpdate(installedVersion);
        const successfulAt = "error" in result ? lastCheckedAt : Date.now();
        if ("error" in result) {
          // Preserve a recent successful check if a manual refresh fails.
          if (manual) {
            setFeedback({ kind: "error", message: result.error });
            return;
          }
        } else {
          setLastCheckedAt(successfulAt);
          setRelease(result.release);
          if (manual && !result.release) setFeedback({ kind: "current" });
        }
        await updateRepository
          .saveCheck({
            attemptedAt: now,
            lastCheckedAt: successfulAt,
            release: "release" in result ? result.release : null,
          })
          .catch(() => undefined);
      } finally {
        pending.current = false;
        setChecking(false);
      }
    },
    [lastCheckedAt],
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
    setDismissed(release.version);
    void updateRepository.dismiss(release.version).catch(() => undefined);
  };

  return {
    installedVersion,
    build: installedVersion ? Application.nativeBuildVersion : null,
    supported: isStableVersion(installedVersion),
    checking: isStableVersion(installedVersion) && (!loaded || checking),
    lastCheckedAt,
    feedback,
    release,
    noticeVersion:
      release && release.version !== dismissed ? release.version : null,
    dismiss,
    check: () => check(true),
  };
}

export type AppUpdates = ReturnType<typeof useAppUpdates>;
