"use client";

import { Button } from "@provisionless/design-system";
import { useEffect, useState } from "react";

import { ANALYTICS_OPEN_PREFERENCES_EVENT } from "../lib/analytics.ts";
import { updateAnalyticsConsent, useAnalyticsConsent } from "../lib/use-analytics-consent.ts";

export interface AnalyticsConsentProps {
  enabled: boolean;
}

/**
 * First-visit analytics consent banner. Nothing is rendered when analytics is disabled, and the
 * banner reappears when the footer's Cookie settings button requests it.
 */
export function AnalyticsConsent({ enabled }: AnalyticsConsentProps) {
  const consent = useAnalyticsConsent();
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const onOpen = () => setRequested(true);
    window.addEventListener(ANALYTICS_OPEN_PREFERENCES_EVENT, onOpen);
    return () => {
      window.removeEventListener(ANALYTICS_OPEN_PREFERENCES_EVENT, onOpen);
    };
  }, [enabled]);

  if (!enabled || (!requested && consent !== null)) {
    return null;
  }

  const choose = (choice: "granted" | "denied") => {
    updateAnalyticsConsent(choice);
    setRequested(false);
  };

  return (
    <aside
      aria-label="Analytics cookie consent"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-3xl rounded-lg border border-border bg-background p-4 text-sm text-foreground shadow-lg"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="font-semibold">Analytics cookies</h2>
          <p className="text-muted-foreground">
            We use Google Analytics cookies to understand how people use Provisionless. Analytics
            only runs if you accept, and you can change your choice later.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => choose("denied")}>
            Reject analytics
          </Button>
          <Button type="button" size="sm" onClick={() => choose("granted")}>
            Accept analytics
          </Button>
        </div>
      </div>
    </aside>
  );
}

/** Footer link that reopens the analytics consent choices at any time. */
export function CookieSettingsButton({ enabled }: { enabled: boolean }) {
  if (!enabled) {
    return null;
  }
  return (
    <button
      type="button"
      className="transition-colors hover:text-foreground"
      onClick={() => window.dispatchEvent(new Event(ANALYTICS_OPEN_PREFERENCES_EVENT))}
    >
      Cookie settings
    </button>
  );
}
