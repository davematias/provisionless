import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  ANALYTICS_SCRIPT_ID,
  DOCS_CTA_EVENT,
  OUTBOUND_GITHUB_EVENT,
  clearAnalyticsCookies,
  ctaEventForAnchor,
  disableAnalytics,
  enableAnalytics,
  measurementScriptUrl,
  parseAnalyticsConsent,
  readStoredConsent,
  resolveAnalyticsConfig,
  storeConsent,
  trackCtaClick,
  trackPageView,
} from "./analytics.ts";

const MEASUREMENT_ID = "G-TEST123456";

type TestWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
};

function testWindow(): TestWindow {
  return window as unknown as TestWindow;
}

beforeEach(() => {
  document.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
  const win = testWindow();
  delete win.dataLayer;
  delete win.gtag;
  delete win[`ga-disable-${MEASUREMENT_ID}`];
  localStorage.clear();
  document.cookie = "_ga=GA1.1.111; path=/";
  document.cookie = "_ga_TEST=1; path=/";
  document.cookie = "theme=dark; path=/";
});

afterEach(() => {
  document.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
});

describe("resolveAnalyticsConfig", () => {
  it("enables analytics only for production with a valid measurement ID", () => {
    expect(
      resolveAnalyticsConfig({
        NODE_ENV: "production",
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "g-test123456",
      }),
    ).toEqual({ measurementId: MEASUREMENT_ID, enabled: true });
  });

  it("stays disabled when unset, blank, invalid, or outside production", () => {
    expect(resolveAnalyticsConfig({ NODE_ENV: "production" })).toEqual({
      measurementId: null,
      enabled: false,
    });
    expect(
      resolveAnalyticsConfig({ NODE_ENV: "production", NEXT_PUBLIC_GA_MEASUREMENT_ID: "   " }),
    ).toEqual({ measurementId: null, enabled: false });
    expect(
      resolveAnalyticsConfig({ NODE_ENV: "production", NEXT_PUBLIC_GA_MEASUREMENT_ID: "UA-123" }),
    ).toEqual({ measurementId: null, enabled: false });
    for (const nodeEnv of ["development", "test"]) {
      expect(
        resolveAnalyticsConfig({
          NODE_ENV: nodeEnv,
          NEXT_PUBLIC_GA_MEASUREMENT_ID: MEASUREMENT_ID,
        }),
      ).toEqual({ measurementId: null, enabled: false });
    }
  });
});

describe("consent storage", () => {
  it("parses only granted and denied values and round-trips through storage", () => {
    expect(parseAnalyticsConsent("granted")).toBe("granted");
    expect(parseAnalyticsConsent("denied")).toBe("denied");
    expect(parseAnalyticsConsent("yes")).toBeNull();
    expect(parseAnalyticsConsent(null)).toBeNull();

    expect(readStoredConsent(localStorage)).toBeNull();
    storeConsent("granted", localStorage);
    expect(localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe("granted");
    expect(readStoredConsent(localStorage)).toBe("granted");
    storeConsent("denied", localStorage);
    expect(readStoredConsent(localStorage)).toBe("denied");
  });

  it("handles unavailable storage cleanly", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    expect(readStoredConsent(broken)).toBeNull();
    expect(() => storeConsent("granted", broken)).not.toThrow();
    expect(readStoredConsent(null)).toBeNull();
  });
});

describe("consent-gated gtag loading", () => {
  it("loads gtag.js once with manual pageviews and privacy defaults", () => {
    expect(measurementScriptUrl(MEASUREMENT_ID)).toBe(
      `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`,
    );

    enableAnalytics(MEASUREMENT_ID);
    enableAnalytics(MEASUREMENT_ID);

    const scripts = document.querySelectorAll<HTMLScriptElement>(`script#${ANALYTICS_SCRIPT_ID}`);
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.src).toBe(measurementScriptUrl(MEASUREMENT_ID));
    expect(scripts[0]?.async).toBe(true);
    expect(scripts[0]?.dataset.measurementId).toBe(MEASUREMENT_ID);

    const dataLayer = testWindow().dataLayer ?? [];
    expect(dataLayer).toHaveLength(2);
    // gtag.js ignores Array entries; the queued commands must be Arguments objects.
    expect(Array.isArray(dataLayer[0])).toBe(false);
    expect(Array.isArray(dataLayer[1])).toBe(false);
    const first = Array.from(dataLayer[0] as ArrayLike<unknown>);
    expect(first[0]).toBe("js");
    expect(first[1]).toBeInstanceOf(Date);
    expect(Array.from(dataLayer[1] as ArrayLike<unknown>)).toEqual([
      "config",
      MEASUREMENT_ID,
      {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      },
    ]);
    expect(testWindow()[`ga-disable-${MEASUREMENT_ID}`]).toBe(false);
  });

  it("tracks pageviews with location, path, and title", () => {
    window.history.replaceState({}, "", "/docs/getting-started?from=nav");
    document.title = "Getting started | Provisionless";
    enableAnalytics(MEASUREMENT_ID);
    trackPageView(MEASUREMENT_ID);

    expect(Array.from(testWindow().dataLayer?.at(-1) as ArrayLike<unknown>)).toEqual([
      "event",
      "page_view",
      {
        send_to: MEASUREMENT_ID,
        page_location: window.location.href,
        page_path: "/docs/getting-started?from=nav",
        page_title: "Getting started | Provisionless",
      },
    ]);
  });

  it("disables analytics and clears only GA cookies when consent is withdrawn", () => {
    enableAnalytics(MEASUREMENT_ID);
    disableAnalytics(MEASUREMENT_ID);

    expect(testWindow()[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
    expect(Array.from(testWindow().dataLayer?.at(-1) as ArrayLike<unknown>)).toEqual([
      "consent",
      "update",
      {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      },
    ]);
    expect(document.cookie).not.toContain("_ga=");
    expect(document.cookie).not.toContain("_ga_TEST=");
    expect(document.cookie).toContain("theme=dark");
  });

  it("does not track anything before analytics has been enabled", () => {
    trackPageView(MEASUREMENT_ID);
    const anchor = document.createElement("a");
    anchor.href = "https://github.com/davematias/provisionless";
    anchor.textContent = "GitHub";
    expect(trackCtaClick(MEASUREMENT_ID, anchor)).toBeNull();
    expect(testWindow().dataLayer).toBeUndefined();
  });
});

describe("CTA event resolution", () => {
  it("treats GitHub links as outbound GitHub events without explicit attributes", () => {
    const anchor = document.createElement("a");
    anchor.href = "https://github.com/davematias/provisionless";
    anchor.textContent = " GitHub ";
    expect(ctaEventForAnchor(anchor)).toEqual({
      eventName: OUTBOUND_GITHUB_EVENT,
      params: {
        link_url: "https://github.com/davematias/provisionless",
        link_text: "GitHub",
      },
    });
  });

  it("uses explicit docs CTA attributes and ignores untracked links", () => {
    const docs = document.createElement("a");
    docs.setAttribute("href", "/docs");
    docs.setAttribute("data-analytics-event", DOCS_CTA_EVENT);
    docs.setAttribute("data-analytics-location", "home_hero");
    docs.textContent = "Read the docs";
    expect(ctaEventForAnchor(docs, "https://provisionless.dev/")).toEqual({
      eventName: DOCS_CTA_EVENT,
      params: {
        link_url: "https://provisionless.dev/docs",
        link_text: "Read the docs",
        cta_location: "home_hero",
      },
    });

    const home = document.createElement("a");
    home.href = "/";
    expect(ctaEventForAnchor(home, "https://provisionless.dev/")).toBeNull();
  });

  it("sends resolved CTA clicks to gtag once enabled", () => {
    enableAnalytics(MEASUREMENT_ID);
    const anchor = document.createElement("a");
    anchor.href = "/docs";
    anchor.setAttribute("data-analytics-event", DOCS_CTA_EVENT);
    anchor.setAttribute("data-analytics-location", "header");
    anchor.textContent = "Docs";

    expect(trackCtaClick(MEASUREMENT_ID, anchor)?.eventName).toBe(DOCS_CTA_EVENT);
    expect(Array.from(testWindow().dataLayer?.at(-1) as ArrayLike<unknown>)).toEqual([
      "event",
      DOCS_CTA_EVENT,
      {
        send_to: MEASUREMENT_ID,
        link_url: `${window.location.origin}/docs`,
        link_text: "Docs",
        cta_location: "header",
      },
    ]);
  });

  it("clears GA cookies directly as well", () => {
    clearAnalyticsCookies();
    expect(document.cookie).not.toContain("_ga");
    expect(document.cookie).toContain("theme=dark");
  });
});
