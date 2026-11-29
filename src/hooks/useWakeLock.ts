"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: "release", listener: () => void) => void;
}

export function useWakeLock(enabled: boolean): {
  supported: boolean;
  active: boolean;
  requestWakeLock: () => Promise<void>;
} {
  const [supported] = useState(
    () => typeof navigator !== "undefined" && "wakeLock" in navigator,
  );
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const requestWakeLock = useCallback(async () => {
    if (!enabled || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }
    const nav = navigator as unknown as {
      wakeLock: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
    };
    const sentinel = await nav.wakeLock.request("screen").catch(() => null);
    if (!sentinel) {
      setActive(false);
      return;
    }
    sentinelRef.current = sentinel;
    setActive(true);
    sentinel.addEventListener("release", () => {
      setActive(false);
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        void current.release().then(() => setActive(false)).catch(() => {});
      }
      return;
    }

    let cancelled = false;
    const acquire = async () => {
      if (cancelled || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
        return;
      }
      const nav = navigator as unknown as {
        wakeLock: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
      };
      const sentinel = await nav.wakeLock.request("screen").catch(() => null);
      if (cancelled) {
        if (sentinel && !sentinel.released) {
          void sentinel.release().catch(() => {});
        }
        return;
      }
      if (!sentinel) {
        setActive(false);
        return;
      }
      sentinelRef.current = sentinel;
      setActive(true);
      sentinel.addEventListener("release", () => {
        setActive(false);
      });
    };

    void acquire();

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && enabled) {
        void acquire();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        void current.release().catch(() => {});
      }
    };
  }, [enabled]);

  return { supported, active, requestWakeLock };
}
