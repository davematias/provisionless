"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import {
  disableAnalytics,
  enableAnalytics,
  trackCtaClick,
  trackPageView,
} from "../lib/analytics.ts";
import { useAnalyticsConsent } from "../lib/use-analytics-consent.ts";

export interface SiteAnalyticsProps {
  measurementId: string | null;
  enabled: boolean;
}

/**
 * Loads GA4 only after consent is granted, sends pageviews for the initial page and subsequent
 * client-side route changes, and forwards clicks on tracked CTA links and GitHub links.
 */
export function SiteAnalytics({ measurementId, enabled }: SiteAnalyticsProps) {
  const pathname = usePathname();
  const consent = useAnalyticsConsent();

  useEffect(() => {
    if (!enabled || !measurementId) {
      return;
    }
    if (consent === "granted") {
      enableAnalytics(measurementId);
      trackPageView(measurementId);
    } else if (consent === "denied") {
      disableAnalytics(measurementId);
    }
  }, [enabled, measurementId, consent, pathname]);

  useEffect(() => {
    if (!enabled || !measurementId || consent !== "granted") {
      return;
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest("a[href]");
      if (anchor) {
        trackCtaClick(measurementId, anchor);
      }
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
    };
  }, [enabled, measurementId, consent]);

  return null;
}
