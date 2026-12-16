import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  ANALYTICS_SCRIPT_ID,
  DOCS_CTA_EVENT,
  OUTBOUND_GITHUB_EVENT,
} from "../lib/analytics.ts";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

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
  navigation.pathname = "/";
  window.history.replaceState({}, "", "/");
  document.title = "Provisionless";
  document.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
  const win = testWindow();
  delete win.dataLayer;
  delete win.gtag;
  delete win[`ga-disable-${MEASUREMENT_ID}`];
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  document.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
});

describe("SiteAnalytics", () => {
  it("does nothing when disabled or without a measurement ID", async () => {
    localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "granted");
    const { rerender } = render(<SiteAnalytics measurementId={MEASUREMENT_ID} enabled={false} />);
    await act(async () => undefined);
    expect(document.getElementById(ANALYTICS_SCRIPT_ID)).toBeNull();
    expect(testWindow().dataLayer).toBeUndefined();

    rerender(<SiteAnalytics measurementId={null} enabled />);
    await act(async () => undefined);
    expect(document.getElementById(ANALYTICS_SCRIPT_ID)).toBeNull();
    expect(testWindow().dataLayer).toBeUndefined();
  });

  it("does not load GA4 or send pageviews before consent", async () => {
    render(<SiteAnalytics measurementId={MEASUREMENT_ID} enabled />);
    await act(async () => undefined);

    expect(document.getElementById(ANALYTICS_SCRIPT_ID)).toBeNull();
    expect(testWindow().dataLayer).toBeUndefined();
  });

  it("loads GA4 after consent and tracks initial and client-side route pageviews", async () => {
    localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "granted");
    const { rerender } = render(<SiteAnalytics measurementId={MEASUREMENT_ID} enabled />);

    await act(async () => undefined);
    expect(document.getElementById(ANALYTICS_SCRIPT_ID)?.getAttribute("src")).toBe(
      `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`,
    );
    expect(events()).toEqual([
      ["event", "page_view", expect.objectContaining({ send_to: MEASUREMENT_ID, page_path: "/" })],
    ]);

    navigation.pathname = "/docs/getting-started";
    window.history.replaceState({}, "", "/docs/getting-started");
    document.title = "Getting started | Provisionless";
    act(() => {
      rerender(<SiteAnalytics measurementId={MEASUREMENT_ID} enabled />);
    });

    expect(events()).toHaveLength(2);
    expect(events().at(-1)).toEqual([
      "event",
      "page_view",
      expect.objectContaining({
        send_to: MEASUREMENT_ID,
        page_path: "/docs/getting-started",
        page_title: "Getting started | Provisionless",
      }),
    ]);
  });

  it("tracks docs CTA and outbound GitHub clicks after consent", async () => {
    localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "granted");
    render(<SiteAnalytics measurementId={MEASUREMENT_ID} enabled />);
    await act(async () => undefined);

    const docs = document.createElement("a");
    docs.href = "/docs";
    docs.textContent = "Read the docs";
    docs.setAttribute("data-analytics-event", DOCS_CTA_EVENT);
    docs.setAttribute("data-analytics-location", "home_hero");
    const github = document.createElement("a");
    github.href = "https://github.com/davematias/provisionless";
    github.textContent = "View on GitHub";
    docs.addEventListener("click", (event) => event.preventDefault());
    github.addEventListener("click", (event) => event.preventDefault());
    document.body.append(docs, github);

    fireEvent.click(docs);
    fireEvent.click(github);

    expect(events().slice(1)).toEqual([
      [
        "event",
        DOCS_CTA_EVENT,
        expect.objectContaining({
          send_to: MEASUREMENT_ID,
          link_url: `${window.location.origin}/docs`,
          link_text: "Read the docs",
          cta_location: "home_hero",
        }),
      ],
      [
        "event",
        OUTBOUND_GITHUB_EVENT,
        expect.objectContaining({
          send_to: MEASUREMENT_ID,
          link_url: "https://github.com/davematias/provisionless",
          link_text: "View on GitHub",
        }),
      ],
    ]);

    docs.remove();
    github.remove();
  });
});
