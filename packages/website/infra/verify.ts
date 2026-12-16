import { resolveAnalyticsConfig } from "../src/lib/analytics.ts";
import { securityHeaders } from "../src/lib/security-headers.ts";

export interface WebsiteVerifyOptions {
  /** Canonical base URL, for example `https://provisionless.dev`. */
  canonicalUrl: string;
  /** Alternate host base URL that must redirect to the canonical host. */
  alternateUrl?: string;
  /** Docs page used for the sample docs check. */
  sampleDocsPath?: string;
  /**
   * Expect the CSP to include the GA4 origins. Defaults to whether a valid measurement ID is
   * present in the environment, because verification targets the production deployment.
   */
  analytics?: boolean;
  /** Injectable fetch implementation for tests. */
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
}

export interface VerifyCheck {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface VerifyResult {
  checks: VerifyCheck[];
  ok: boolean;
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs the live checks for the deployed marketing website: pages and docs search respond over the
 * configured URL with the expected security headers, and the alternate host redirects to the
 * canonical host.
 */
export async function verifyWebsite(options: WebsiteVerifyOptions): Promise<VerifyResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const canonicalUrl = trimTrailingSlash(options.canonicalUrl);
  const alternateUrl = options.alternateUrl ? trimTrailingSlash(options.alternateUrl) : undefined;
  const sampleDocsPath = options.sampleDocsPath ?? "/docs/getting-started";
  const expectedHeaders = securityHeaders({
    isDevelopment: false,
    analytics:
      options.analytics ??
      resolveAnalyticsConfig({ ...process.env, NODE_ENV: "production" }).enabled,
  });
  const checks: VerifyCheck[] = [];

  const paths = ["/", "/docs", sampleDocsPath, "/api/search?query=serverless"];

  for (const path of paths) {
    const url = `${canonicalUrl}${path}`;
    try {
      const response = await fetchImpl(url, { redirect: "manual" });
      const body = await response.text();
      if (response.status !== 200) {
        checks.push({
          name: `GET ${path}`,
          ok: false,
          detail: `expected 200, got ${response.status}`,
        });
      } else if (body.trim() === "") {
        checks.push({ name: `GET ${path}`, ok: false, detail: "response body was empty" });
      } else if (
        path.startsWith("/api/search") &&
        !response.headers.get("content-type")?.includes("application/json")
      ) {
        checks.push({ name: `GET ${path}`, ok: false, detail: "search response was not JSON" });
      } else {
        checks.push({ name: `GET ${path}`, ok: true });
      }

      const missing = expectedHeaders.filter(
        (header) => response.headers.get(header.key) !== header.value,
      );
      if (missing.length > 0) {
        checks.push({
          name: `security headers on ${path}`,
          ok: false,
          detail: missing
            .map((header) => {
              const actual = response.headers.get(header.key);
              return `${header.key}: ${actual === null ? "missing" : JSON.stringify(actual)}`;
            })
            .join("; "),
        });
      } else {
        checks.push({ name: `security headers on ${path}`, ok: true });
      }
    } catch (error) {
      checks.push({ name: `GET ${path}`, ok: false, detail: describeError(error) });
    }
  }

  if (alternateUrl) {
    for (const path of ["/", "/docs?from=alternate"]) {
      try {
        const response = await fetchImpl(`${alternateUrl}${path}`, { redirect: "manual" });
        const location = response.headers.get("location");
        const expectedLocation = `${canonicalUrl}${path}`;
        const ok = response.status === 301 && location === expectedLocation;
        checks.push({
          name: `redirect ${path} from alternate host`,
          ok,
          ...(ok
            ? {}
            : {
                detail: `expected 301 to ${expectedLocation}, got ${response.status} to ${location ?? "no location"}`,
              }),
        });
      } catch (error) {
        checks.push({
          name: `redirect ${path} from alternate host`,
          ok: false,
          detail: describeError(error),
        });
      }
    }
  }

  return { checks, ok: checks.every((check) => check.ok) };
}
