import { resolveAnalyticsConfig } from "../src/lib/analytics.ts";
import { securityHeaders } from "../src/lib/security-headers.ts";

export interface WebsiteVerifyOptions {
  /** Canonical base URL, for example `https://provisionless.dev`. */
  canonicalUrl: string;
  /** Alternate host base URL that must redirect to the canonical host. */
  alternateUrl?: string;
  /**
   * Base URL used for HTTP requests when checking a local or preview server. Canonical URLs,
   * sitemap entries, and redirects are still expected to use `canonicalUrl`.
   */
  fetchBaseUrl?: string;
  /** Docs page used for the sample docs check. */
  sampleDocsPath?: string;
  /**
   * Expect the CSP to include the GA4 origins. Defaults to whether a valid measurement ID is
   * present in the environment, because verification targets the production deployment.
   */
  analytics?: boolean;
  /** Optional expected search-console verification tokens. Defaults to the public env vars. */
  verification?: { google?: string; bing?: string };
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

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

function decodeHtml(value: string): string {
  // Decode in a single pass so encoded entities such as `&amp;quot;` are not decoded twice.
  return value.replace(
    /&(?:amp|quot|#x27|#39|lt|gt);/g,
    (entity) => HTML_ENTITIES[entity] ?? entity,
  );
}

function parseAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const pattern = /([a-zA-Z_:][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(tag)) !== null) {
    const name = match[1]?.toLowerCase();
    if (name) {
      attributes[name] = decodeHtml(match[2] ?? match[3] ?? "");
    }
  }
  return attributes;
}

export function extractMetaTags(html: string): Map<string, string> {
  const meta = new Map<string, string>();
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const key = attrs.name ?? attrs.property;
    if (key && attrs.content !== undefined) {
      meta.set(key.toLowerCase(), attrs.content);
    }
  }
  return meta;
}

export function extractCanonical(html: string): string | undefined {
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    if (attrs.rel?.toLowerCase().split(/\s+/).includes("canonical")) {
      return attrs.href;
    }
  }
  return undefined;
}

function extractTitle(html: string): string | undefined {
  const match = /<title>([\s\S]*?)<\/title>/i.exec(html);
  return match?.[1] === undefined ? undefined : decodeHtml(match[1]).trim();
}

export interface ParsedJsonLd {
  types: string[];
  errors: string[];
}

export function parseJsonLd(html: string): ParsedJsonLd {
  const types: string[] = [];
  const errors: string[] = [];
  const pattern = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(pattern)) {
    try {
      const data = JSON.parse(match[1] ?? "") as unknown;
      const nodes =
        typeof data === "object" && data !== null
          ? Array.isArray((data as Record<string, unknown>)["@graph"])
            ? ((data as Record<string, unknown>)["@graph"] as unknown[])
            : [data]
          : [];
      for (const node of nodes) {
        if (typeof node !== "object" || node === null) {
          continue;
        }
        const type = (node as Record<string, unknown>)["@type"];
        if (typeof type === "string") {
          types.push(type);
        } else if (Array.isArray(type)) {
          for (const entry of type) {
            if (typeof entry === "string") {
              types.push(entry);
            }
          }
        }
      }
    } catch (error) {
      errors.push(describeError(error));
    }
  }
  return { types, errors };
}

interface PageSeoSummary {
  title?: string;
  description?: string;
}

function checkHtmlPage(
  path: string,
  html: string,
  canonicalUrl: string,
  docsPaths: readonly string[],
): { checks: VerifyCheck[]; summary: PageSeoSummary } {
  const checks: VerifyCheck[] = [];
  const meta = extractMetaTags(html);
  const title = extractTitle(html);
  const description = meta.get("description")?.trim();
  const canonical = extractCanonical(html);
  const expectedCanonical = path === "/" ? canonicalUrl : `${canonicalUrl}${path}`;
  const expectedImage = `${canonicalUrl}/social-preview.png`;
  const expectedType = path === "/" ? "website" : "article";
  const problems: string[] = [];

  if (!title) problems.push("missing <title>");
  if (!description) problems.push("missing meta description");
  if (canonical !== expectedCanonical) {
    problems.push(`canonical: expected ${expectedCanonical}, got ${canonical ?? "missing"}`);
  }
  if (meta.get("robots")?.toLowerCase().includes("noindex")) {
    problems.push("page unexpectedly contains robots noindex");
  }
  for (const key of [
    "og:title",
    "og:description",
    "og:url",
    "og:type",
    "og:image",
    "og:site_name",
    "twitter:card",
    "twitter:title",
    "twitter:description",
    "twitter:image",
  ]) {
    if (!meta.get(key)) {
      problems.push(`missing ${key}`);
    }
  }
  if (meta.get("og:url") && meta.get("og:url") !== expectedCanonical) {
    problems.push(`og:url: expected ${expectedCanonical}, got ${meta.get("og:url")}`);
  }
  if (meta.get("og:type") && meta.get("og:type") !== expectedType) {
    problems.push(`og:type: expected ${expectedType}, got ${meta.get("og:type")}`);
  }
  if (meta.get("og:image") && meta.get("og:image") !== expectedImage) {
    problems.push(`og:image: expected ${expectedImage}, got ${meta.get("og:image")}`);
  }
  if (meta.get("twitter:image") && meta.get("twitter:image") !== expectedImage) {
    problems.push(`twitter:image: expected ${expectedImage}, got ${meta.get("twitter:image")}`);
  }
  checks.push({
    name: `SEO metadata on ${path}`,
    ok: problems.length === 0,
    ...(problems.length > 0 ? { detail: problems.join("; ") } : {}),
  });

  const jsonLd = parseJsonLd(html);
  const expectedTypes =
    path === "/"
      ? ["Organization", "WebSite", "SoftwareApplication"]
      : ["Article", "BreadcrumbList"];
  const missingTypes = expectedTypes.filter((type) => !jsonLd.types.includes(type));
  const jsonLdProblems = [
    ...jsonLd.errors.map((error) => `invalid JSON-LD: ${error}`),
    ...(missingTypes.length > 0 ? [`missing @type: ${missingTypes.join(", ")}`] : []),
  ];
  checks.push({
    name: `JSON-LD on ${path}`,
    ok: jsonLdProblems.length === 0,
    ...(jsonLdProblems.length > 0 ? { detail: jsonLdProblems.join("; ") } : {}),
  });

  if (docsPaths.includes(path)) {
    const h1Count = [...html.matchAll(/<h1\b/gi)].length;
    const h2OrH3Count = [...html.matchAll(/<h[23]\b/gi)].length;
    const headingProblems: string[] = [];
    if (h1Count !== 1) headingProblems.push(`expected exactly one <h1>, found ${h1Count}`);
    if (path !== "/docs" && h2OrH3Count === 0) {
      headingProblems.push("expected section headings below the page title");
    }
    checks.push({
      name: `heading hierarchy on ${path}`,
      ok: headingProblems.length === 0,
      ...(headingProblems.length > 0 ? { detail: headingProblems.join("; ") } : {}),
    });
  }

  return {
    checks,
    summary: {
      ...(title === undefined ? {} : { title }),
      ...(description === undefined ? {} : { description }),
    },
  };
}

function duplicateValues(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

/**
 * Runs the live checks for the deployed marketing website: pages and docs search respond over the
 * configured URL with the expected security headers, SEO metadata/JSON-LD, sitemap, robots, 404
 * noindex behavior, and alternate-host redirects to the canonical host.
 */
export async function verifyWebsite(options: WebsiteVerifyOptions): Promise<VerifyResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const canonicalUrl = trimTrailingSlash(options.canonicalUrl);
  const fetchBase = trimTrailingSlash(options.fetchBaseUrl ?? options.canonicalUrl);
  const alternateUrl = options.alternateUrl ? trimTrailingSlash(options.alternateUrl) : undefined;
  const sampleDocsPath = options.sampleDocsPath ?? "/docs/getting-started";
  const expectedHeaders = securityHeaders({
    isDevelopment: false,
    analytics:
      options.analytics ??
      resolveAnalyticsConfig({ ...process.env, NODE_ENV: "production" }).enabled,
  });
  const checks: VerifyCheck[] = [];
  const summaries: PageSeoSummary[] = [];
  let homeHtml = "";

  const paths = ["/", "/docs", sampleDocsPath, "/api/search?query=serverless"];

  for (const path of paths) {
    const url = `${fetchBase}${path}`;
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

      if (!path.startsWith("/api/search") && response.status === 200) {
        if (path === "/") {
          homeHtml = body;
        }
        const page = checkHtmlPage(path, body, canonicalUrl, ["/docs", sampleDocsPath]);
        checks.push(...page.checks);
        summaries.push(page.summary);
      }
    } catch (error) {
      checks.push({ name: `GET ${path}`, ok: false, detail: describeError(error) });
    }
  }

  const duplicateTitles = duplicateValues(summaries.map((summary) => summary.title));
  const duplicateDescriptions = duplicateValues(summaries.map((summary) => summary.description));
  checks.push({
    name: "unique page titles and descriptions",
    ok: duplicateTitles.length === 0 && duplicateDescriptions.length === 0,
    ...(duplicateTitles.length > 0 || duplicateDescriptions.length > 0
      ? {
          detail: [
            ...(duplicateTitles.length > 0
              ? [`duplicate titles: ${duplicateTitles.join(", ")}`]
              : []),
            ...(duplicateDescriptions.length > 0
              ? [`duplicate descriptions: ${duplicateDescriptions.join(", ")}`]
              : []),
          ].join("; "),
        }
      : {}),
  });

  // sitemap.xml
  try {
    const response = await fetchImpl(`${fetchBase}/sitemap.xml`, { redirect: "manual" });
    const body = await response.text();
    const problems: string[] = [];
    if (response.status !== 200) {
      problems.push(`expected 200, got ${response.status}`);
    }
    if (!response.headers.get("content-type")?.includes("xml")) {
      problems.push(`unexpected content-type ${response.headers.get("content-type") ?? "missing"}`);
    }
    const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
      decodeHtml(match[1] ?? ""),
    );
    for (const expected of [
      `${canonicalUrl}/`,
      `${canonicalUrl}/docs`,
      `${canonicalUrl}${sampleDocsPath}`,
    ]) {
      if (!locs.includes(expected)) problems.push(`missing <loc>${expected}</loc>`);
    }
    if (locs.some((loc) => !loc.startsWith(`${canonicalUrl}/`))) {
      problems.push("sitemap contains a URL outside the canonical site");
    }
    checks.push({
      name: "sitemap.xml",
      ok: problems.length === 0,
      ...(problems.length > 0 ? { detail: problems.join("; ") } : {}),
    });
  } catch (error) {
    checks.push({ name: "sitemap.xml", ok: false, detail: describeError(error) });
  }

  // robots.txt
  try {
    const response = await fetchImpl(`${fetchBase}/robots.txt`, { redirect: "manual" });
    const body = await response.text();
    const problems: string[] = [];
    if (response.status !== 200) problems.push(`expected 200, got ${response.status}`);
    if (!/user-agent:\s*\*/i.test(body)) problems.push("missing User-Agent: *");
    if (!/^allow:\s*\//im.test(body)) problems.push("missing Allow: /");
    if (/^disallow:\s*\/\s*$/im.test(body)) problems.push("site is disallowed from crawling");
    if (!body.includes(`Sitemap: ${canonicalUrl}/sitemap.xml`)) {
      problems.push("missing Sitemap reference");
    }
    checks.push({
      name: "robots.txt",
      ok: problems.length === 0,
      ...(problems.length > 0 ? { detail: problems.join("; ") } : {}),
    });
  } catch (error) {
    checks.push({ name: "robots.txt", ok: false, detail: describeError(error) });
  }

  // 404 responses must not be indexed.
  try {
    const response = await fetchImpl(`${fetchBase}/__seo-not-found-check__`, {
      redirect: "manual",
    });
    const body = await response.text();
    const robots = extractMetaTags(body).get("robots") ?? "";
    const ok = response.status === 404 && robots.toLowerCase().includes("noindex");
    checks.push({
      name: "404 responses are not indexed",
      ok,
      ...(ok
        ? {}
        : {
            detail: `expected 404 with robots noindex, got ${response.status} with robots ${JSON.stringify(robots)}`,
          }),
    });
  } catch (error) {
    checks.push({ name: "404 responses are not indexed", ok: false, detail: describeError(error) });
  }

  const googleVerification =
    options.verification?.google ?? process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
  const bingVerification =
    options.verification?.bing ?? process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim();
  if (googleVerification || bingVerification) {
    const meta = extractMetaTags(homeHtml);
    const problems: string[] = [];
    if (googleVerification && meta.get("google-site-verification") !== googleVerification) {
      problems.push("missing or mismatched google-site-verification meta tag");
    }
    if (bingVerification && meta.get("msvalidate.01") !== bingVerification) {
      problems.push("missing or mismatched msvalidate.01 meta tag");
    }
    checks.push({
      name: "search console verification meta tags",
      ok: problems.length === 0,
      ...(problems.length > 0 ? { detail: problems.join("; ") } : {}),
    });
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
