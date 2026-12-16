import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ANALYTICS_CONSENT_STORAGE_KEY, ANALYTICS_SCRIPT_ID } from "../lib/analytics.ts";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { AnalyticsConsent, CookieSettingsButton } from "./analytics-consent.tsx";
import { SiteAnalytics } from "./site-analytics.tsx";

const MEASUREMENT_ID = "G-TEST123456";

type TestWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
};

function testWindow(): TestWindow {
  return window as unknown as TestWindow;
}

function events(): unknown[][] {
  return (testWindow().dataLayer ?? [])
    .map((entry) => Array.from(entry as ArrayLike<unknown>))
    .filter((entry) => entry[0] === "event");
}

beforeEach(() => {
  document.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
  const win = testWindow();
  delete win.dataLayer;
  delete win.gtag;
  delete win[`ga-disable-${MEASUREMENT_ID}`];
  localStorage.clear();
  document.cookie = "_ga=GA1.1.111; path=/";
});

afterEach(() => {
  cleanup();
  document.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
});

describe("AnalyticsConsent", () => {
  it("renders nothing when analytics is disabled", async () => {
    const { container } = render(
      <>
        <AnalyticsConsent enabled={false} />
        <CookieSettingsButton enabled={false} />
      </>,
    );
    await act(async () => undefined);
    expect(container.innerHTML).toBe("");
  });

  it("asks for consent without loading GA4 and respects rejection", async () => {
    render(
      <>
        <AnalyticsConsent enabled />
        <SiteAnalytics measurementId={MEASUREMENT_ID} enabled />
      </>,
    );

    expect(await screen.findByRole("heading", { name: "Analytics cookies" })).toBeDefined();
    expect(document.getElementById(ANALYTICS_SCRIPT_ID)).toBeNull();
    expect(testWindow().dataLayer).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Reject analytics" }));

    expect(localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe("denied");
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Analytics cookies" })).toBeNull();
    });
    expect(document.getElementById(ANALYTICS_SCRIPT_ID)).toBeNull();
    expect(testWindow().dataLayer).toBeUndefined();
    expect(events()).toEqual([]);
  });

  it("persists acceptance, loads GA4, and lets visitors change their mind later", async () => {
    render(
      <>
        <AnalyticsConsent enabled />
        <CookieSettingsButton enabled />
        <SiteAnalytics measurementId={MEASUREMENT_ID} enabled />
      </>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Accept analytics" }));

    expect(localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe("granted");
    await waitFor(() => {
      expect(document.getElementById(ANALYTICS_SCRIPT_ID)).not.toBeNull();
    });
    expect(events()).toHaveLength(1);
    expect(events()[0]?.[1]).toBe("page_view");

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Analytics cookies" })).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: "Cookie settings" }));
    expect(await screen.findByRole("heading", { name: "Analytics cookies" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Reject analytics" }));

    expect(localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe("denied");
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Analytics cookies" })).toBeNull();
    });
    expect(testWindow()[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
    expect(document.cookie).not.toContain("_ga=GA1.1.111");
  });
});
