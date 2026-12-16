"use client";

import { useEffect, useState } from "react";

import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  readStoredConsent,
  storeConsent,
  type AnalyticsConsent,
} from "./analytics.ts";

/**
 * Persists a consent choice and notifies every listening component on the page.
 */
export function updateAnalyticsConsent(consent: AnalyticsConsent): void {
  storeConsent(consent, typeof window === "undefined" ? null : window.localStorage);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<AnalyticsConsent>(ANALYTICS_CONSENT_CHANGED_EVENT, { detail: consent }),
    );
  }
}

/**
 * Reads the stored analytics consent after hydration and keeps it in sync across components and
 * browser tabs. Returns `undefined` before hydration, `null` when no choice has been made, or the
 * stored decision.
 */
export function useAnalyticsConsent(): AnalyticsConsent | null | undefined {
  const [consent, setConsent] = useState<AnalyticsConsent | null | undefined>(undefined);

  useEffect(() => {
    const read = () => {
      let storage: Storage | null = null;
      try {
        storage = window.localStorage;
      } catch {
        storage = null;
      }
      setConsent(readStoredConsent(storage));
    };
    read();

    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<AnalyticsConsent>).detail;
      if (detail === "granted" || detail === "denied") {
        setConsent(detail);
      } else {
        read();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === "provisionless-analytics-consent") {
        read();
      }
    };
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, onChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return consent;
}
