export type AnalyticsConsent = "granted" | "denied";

export interface AnalyticsConfig {
  measurementId: string | null;
  enabled: boolean;
}

export const ANALYTICS_MEASUREMENT_ID_ENV = "NEXT_PUBLIC_GA_MEASUREMENT_ID";
export const ANALYTICS_CONSENT_STORAGE_KEY = "provisionless-analytics-consent";
export const ANALYTICS_CONSENT_CHANGED_EVENT = "provisionless:analytics-consent-changed";
export const ANALYTICS_OPEN_PREFERENCES_EVENT = "provisionless:open-analytics-preferences";
export const ANALYTICS_SCRIPT_ID = "provisionless-ga4-script";
export const GA_SCRIPT_ORIGIN = "https://www.googletagmanager.com";

/** GA4 custom event names sent for CTA clicks. */
export const OUTBOUND_GITHUB_EVENT = "outbound_github_click";
export const DOCS_CTA_EVENT = "docs_cta_click";

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;

type SiteEnv = Record<string, string | undefined>;

/**
 * Resolves the public analytics configuration. Analytics is enabled only for production builds
 * with a valid GA4 measurement ID, so local development, tests, and builds without the variable
 * stay completely inert.
 */
export function resolveAnalyticsConfig(env: SiteEnv = process.env): AnalyticsConfig {
  const raw = env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim().toUpperCase();
  if (env.NODE_ENV !== "production" || !raw || !MEASUREMENT_ID_PATTERN.test(raw)) {
    return { measurementId: null, enabled: false };
  }
  return { measurementId: raw, enabled: true };
}

export function parseAnalyticsConsent(value: string | null | undefined): AnalyticsConsent | null {
  return value === "granted" || value === "denied" ? value : null;
}

export function readStoredConsent(storage: Storage | null | undefined): AnalyticsConsent | null {
  if (!storage) {
    return null;
  }
  try {
    return parseAnalyticsConsent(storage.getItem(ANALYTICS_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function storeConsent(
  consent: AnalyticsConsent,
  storage: Storage | null | undefined = typeof window === "undefined" ? null : window.localStorage,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, consent);
  } catch {
    // Storage can be unavailable (private browsing, disabled cookies); the choice still applies
    // for the current page through the consent-changed event.
  }
}

export function measurementScriptUrl(measurementId: string): string {
  return `${GA_SCRIPT_ORIGIN}/gtag/js?id=${encodeURIComponent(measurementId)}`;
}

interface AnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
}

function analyticsWindow(doc: Document): AnalyticsWindow {
  const view = doc.defaultView ?? (typeof window === "undefined" ? undefined : window);
  if (!view) {
    throw new Error("Analytics requires a browser window");
  }
  return view as unknown as AnalyticsWindow;
}

export function analyticsScriptElement(doc: Document = document): HTMLScriptElement | null {
  return doc.querySelector<HTMLScriptElement>(`script#${ANALYTICS_SCRIPT_ID}`);
}

function ensureGtag(doc: Document): (...args: unknown[]) => void {
  const view = analyticsWindow(doc);
  if (!view.dataLayer) {
    view.dataLayer = [];
  }
  if (!view.gtag) {
    const dataLayer = view.dataLayer;
    // gtag.js only processes the Arguments object from a classic function call; arrays pushed
    // by rest-parameter arrows are silently ignored, so keep the canonical snippet shape.
    view.gtag = function gtag() {
      dataLayer.push(arguments);
    };
  }
  return view.gtag;
}

/**
 * Loads gtag.js and configures GA4 once. Must only be called after consent is granted. The
 * automatic pageview is turned off so the React tracking component owns pageview timing, including
 * client-side route changes.
 */
export function enableAnalytics(measurementId: string, doc: Document = document): void {
  const view = analyticsWindow(doc);
  view[`ga-disable-${measurementId}`] = false;
  const gtag = ensureGtag(doc);
  const existing = analyticsScriptElement(doc);
  if (existing?.dataset.measurementId === measurementId) {
    return;
  }

  if (existing) {
    existing.remove();
  }
  gtag("js", new Date());
  gtag("config", measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = doc.createElement("script");
  script.id = ANALYTICS_SCRIPT_ID;
  script.async = true;
  script.dataset.measurementId = measurementId;
  script.src = measurementScriptUrl(measurementId);
  doc.head.appendChild(script);
}

export function clearAnalyticsCookies(doc: Document = document): void {
  const names = doc.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter((name) => name === "_ga" || name.startsWith("_ga_"));
  const host = doc.location?.hostname;
  for (const name of names) {
    doc.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    if (host) {
      doc.cookie = `${name}=; Max-Age=0; path=/; domain=${host}; SameSite=Lax`;
      doc.cookie = `${name}=; Max-Age=0; path=/; domain=.${host}; SameSite=Lax`;
    }
  }
}

/**
 * Stops analytics after consent is withdrawn: sets Google's opt-out flag, updates consent mode,
 * and deletes GA cookies. The already-loaded gtag script stops sending hits.
 */
export function disableAnalytics(measurementId: string, doc: Document = document): void {
  const view = analyticsWindow(doc);
  view[`ga-disable-${measurementId}`] = true;
  view.gtag?.("consent", "update", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  clearAnalyticsCookies(doc);
}

export function trackPageView(measurementId: string, doc: Document = document): void {
  const view = doc.defaultView;
  if (!view) {
    return;
  }
  const gtag = (view as unknown as AnalyticsWindow).gtag;
  if (!gtag) {
    return;
  }
  gtag("event", "page_view", {
    send_to: measurementId,
    page_location: view.location.href,
    page_path: `${view.location.pathname}${view.location.search}`,
    page_title: doc.title,
  });
}

export interface CtaEvent {
  eventName: string;
  params: {
    link_url: string;
    link_text: string;
    cta_location?: string;
  };
}

/**
 * Resolves the CTA event for an anchor. Explicit `data-analytics-event` attributes win; otherwise
 * links to github.com are treated as outbound GitHub events. Docs CTAs opt in explicitly.
 */
export function ctaEventForAnchor(anchor: Element, baseUrl?: string): CtaEvent | null {
  const href = anchor.getAttribute("href")?.trim();
  if (!href) {
    return null;
  }
  let resolved: URL;
  try {
    resolved = new URL(
      href,
      baseUrl ??
        (typeof window === "undefined" ? "https://provisionless.dev" : window.location.href),
    );
  } catch {
    return null;
  }
  const explicit = anchor.getAttribute("data-analytics-event")?.trim();
  const isGithub = resolved.hostname === "github.com" || resolved.hostname === "www.github.com";
  const eventName = explicit || (isGithub ? OUTBOUND_GITHUB_EVENT : "");
  if (!eventName) {
    return null;
  }
  const location = anchor.getAttribute("data-analytics-location")?.trim();
  return {
    eventName,
    params: {
      link_url: resolved.href,
      link_text: anchor.textContent?.trim() ?? "",
      ...(location ? { cta_location: location } : {}),
    },
  };
}

export function trackCtaClick(
  measurementId: string,
  anchor: Element,
  doc: Document = document,
): CtaEvent | null {
  const click = ctaEventForAnchor(anchor, doc.defaultView?.location.href);
  if (!click) {
    return null;
  }
  const gtag = (doc.defaultView as unknown as AnalyticsWindow | null)?.gtag;
  if (!gtag) {
    return null;
  }
  gtag("event", click.eventName, { send_to: measurementId, ...click.params });
  return click;
}
