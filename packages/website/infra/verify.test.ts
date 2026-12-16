import { describe, expect, it } from "vitest";

import { securityHeaders } from "../src/lib/security-headers.ts";
import { extractMetaTags, verifyWebsite } from "./verify.ts";

const CANONICAL = "https://provisionless.dev";

function successHeaders(analytics = false): Headers {
  const headers = new Headers();
  for (const header of securityHeaders({ isDevelopment: false, analytics })) {
    headers.set(header.key, header.value);
  }
  return headers;
}

function responseWithHeaders(body: string, status = 200, headers = successHeaders()): Response {
  return new Response(body, { status, headers });
}

function pageHtml(
  path: string,
  canonicalUrl: string,
  options: { title?: string; description?: string; verification?: boolean } = {},
): string {
  const isHome = path === "/";
  const canonical = isHome ? canonicalUrl : `${canonicalUrl}${path}`;
  const title =
    options.title ??
    (isHome
      ? "Provisionless — A serverless, headless CMS"
      : path === "/docs"
        ? "Introduction | Provisionless"
        : "Getting started | Provisionless");
  const description =
    options.description ??
    (isHome
      ? "Provisionless is a serverless, headless CMS."
      : path === "/docs"
        ? "Provisionless is a serverless, headless CMS that runs in your own AWS account."
        : "Deploy Provisionless to AWS and create your first content type.");
  const ogType = isHome ? "website" : "article";
  const image = `${canonicalUrl}/social-preview.png`;
  const jsonLd = isHome
    ? {
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization" },
          { "@type": "WebSite" },
          { "@type": "SoftwareApplication" },
        ],
      }
    : {
        "@context": "https://schema.org",
        "@graph": [{ "@type": "Article" }, { "@type": "BreadcrumbList" }],
      };
  return `<!doctype html><html><head>
<title>${title}</title>
<meta name="description" content="${description}"/>
<link rel="canonical" href="${canonical}"/>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${description}"/>
<meta property="og:url" content="${canonical}"/>
<meta property="og:type" content="${ogType}"/>
<meta property="og:image" content="${image}"/>
<meta property="og:site_name" content="Provisionless"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${title}"/>
<meta name="twitter:description" content="${description}"/>
<meta name="twitter:image" content="${image}"/>
${options.verification ? '<meta name="google-site-verification" content="google-token"/><meta name="msvalidate.01" content="bing-token"/>' : ""}
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head><body><h1>${title}</h1>${isHome ? "" : "<h2>Section</h2>"}</body></html>`;
}

function sitemapXml(canonicalUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset>
<url><loc>${canonicalUrl}/</loc></url>
<url><loc>${canonicalUrl}/docs</loc></url>
<url><loc>${canonicalUrl}/docs/agents</loc></url>
<url><loc>${canonicalUrl}/docs/getting-started</loc></url>
</urlset>`;
}

function robotsTxt(canonicalUrl: string): string {
  return `User-Agent: *\nAllow: /\nSitemap: ${canonicalUrl}/sitemap.xml\nHost: ${canonicalUrl}\n`;
}

function notFoundHtml(): string {
  return '<!doctype html><html><head><meta name="robots" content="noindex"/><title>404</title></head><body><h1>404</h1></body></html>';
}

function successfulFetch(
  options: {
    canonicalUrl?: string;
    analytics?: boolean;
    verification?: boolean;
    overrides?: (url: URL) => Response | undefined;
  } = {},
): (input: string, init?: RequestInit) => Promise<Response> {
  const canonicalUrl = options.canonicalUrl ?? CANONICAL;
  return async (input) => {
    const url = new URL(input);
    const overridden = options.overrides?.(url);
    if (overridden) {
      return overridden;
    }
    if (url.hostname === "www.provisionless.dev") {
      return new Response(null, {
        status: 301,
        headers: { location: `${canonicalUrl}${url.pathname}${url.search}` },
      });
    }
    if (url.pathname === "/api/search") {
      const headers = successHeaders(options.analytics);
      headers.set("content-type", "application/json");
      return new Response("[]", { status: 200, headers });
    }
    if (url.pathname === "/sitemap.xml") {
      const headers = successHeaders(options.analytics);
      headers.set("content-type", "application/xml");
      return new Response(sitemapXml(canonicalUrl), { status: 200, headers });
    }
    if (url.pathname === "/robots.txt") {
      const headers = successHeaders(options.analytics);
      headers.set("content-type", "text/plain");
      return new Response(robotsTxt(canonicalUrl), { status: 200, headers });
    }
    if (url.pathname === "/__seo-not-found-check__") {
      return responseWithHeaders(notFoundHtml(), 404, successHeaders(options.analytics));
    }
    return responseWithHeaders(
      pageHtml(url.pathname, canonicalUrl, { verification: options.verification }),
      200,
      successHeaders(options.analytics),
    );
  };
}

describe("extractMetaTags", () => {
  it("decodes HTML entities in one pass without double-unescaping", () => {
    const meta = extractMetaTags(
      '<meta name="description" content="a &amp; &quot;quoted&quot; &amp;quot; literal &amp;lt;"/>',
    );
    expect(meta.get("description")).toBe('a & "quoted" &quot; literal &lt;');
  });
});

describe("verifyWebsite", () => {
  it("passes when pages, metadata, JSON-LD, sitemap, robots, 404, security headers, and redirects work", async () => {
    const requested: string[] = [];
    const fetchImpl = successfulFetch({
      verification: true,
      overrides: (url) => {
        requested.push(`${url.hostname}${url.pathname}${url.search}`);
        return undefined;
      },
    });
    const result = await verifyWebsite({
      canonicalUrl: "https://provisionless.dev/",
      alternateUrl: "https://www.provisionless.dev",
      verification: { google: "google-token", bing: "bing-token" },
      fetchImpl,
    });

    expect(result.ok).toBe(true);
    expect(result.checks.every((check) => check.ok)).toBe(true);
    expect(result.checks.map((check) => check.name)).toEqual(
      expect.arrayContaining([
        "GET /",
        "SEO metadata on /",
        "JSON-LD on /",
        "SEO metadata on /docs",
        "JSON-LD on /docs",
        "heading hierarchy on /docs",
        "SEO metadata on /docs/getting-started",
        "heading hierarchy on /docs/getting-started",
        "unique page titles and descriptions",
        "sitemap.xml",
        "robots.txt",
        "404 responses are not indexed",
        "search console verification meta tags",
        "redirect /docs?from=alternate from alternate host",
      ]),
    );
    expect(requested).toContain("provisionless.dev/docs/getting-started");
    expect(requested).toContain("provisionless.dev/sitemap.xml");
    expect(requested).toContain("provisionless.dev/robots.txt");
  });

  it("reports missing security headers, bad statuses, wrong redirects, and SEO problems", async () => {
    const headersWithoutCsp = successHeaders();
    headersWithoutCsp.delete("Content-Security-Policy");
    const result = await verifyWebsite({
      canonicalUrl: CANONICAL,
      alternateUrl: "https://www.provisionless.dev",
      fetchImpl: successfulFetch({
        overrides: (url) => {
          if (url.hostname === "www.provisionless.dev") {
            return new Response(null, {
              status: 302,
              headers: { location: "https://elsewhere.example/" },
            });
          }
          if (url.pathname === "/docs") {
            return responseWithHeaders(
              pageHtml("/docs", CANONICAL, { title: "Same title", description: "Same desc" }),
              200,
              headersWithoutCsp,
            );
          }
          if (url.pathname === "/docs/getting-started") {
            return responseWithHeaders(
              pageHtml("/docs/getting-started", CANONICAL, {
                title: "Same title",
                description: "Same desc",
              })
                .replace("<h1>", "<h2>")
                .replace("</h1>", "</h2>"),
            );
          }
          if (url.pathname === "/sitemap.xml") {
            return responseWithHeaders(
              "<urlset><url><loc>https://wrong.example/</loc></url></urlset>",
            );
          }
          if (url.pathname === "/robots.txt") {
            return responseWithHeaders("User-Agent: *\nDisallow: /\n");
          }
          if (url.pathname === "/__seo-not-found-check__") {
            return responseWithHeaders(
              '<html><head><meta name="robots" content="index"/></head><body>404</body></html>',
              404,
            );
          }
          if (url.pathname === "/api/search") {
            const headers = successHeaders();
            headers.set("content-type", "text/plain");
            return new Response("not json", { status: 200, headers });
          }
          return undefined;
        },
      }),
    });

    expect(result.ok).toBe(false);
    const find = (name: string) => result.checks.find((check) => check.name === name);
    expect(find("security headers on /docs")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("Content-Security-Policy: missing"),
    });
    expect(find("GET /api/search?query=serverless")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("not JSON"),
    });
    expect(find("unique page titles and descriptions")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("duplicate titles: Same title"),
    });
    expect(find("heading hierarchy on /docs/getting-started")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("expected exactly one <h1>"),
    });
    expect(find("sitemap.xml")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("missing <loc>"),
    });
    expect(find("robots.txt")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("missing Allow"),
    });
    expect(find("404 responses are not indexed")).toMatchObject({ ok: false });
    expect(find("redirect /docs?from=alternate from alternate host")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("expected 301"),
    });
  });

  it("checks canonical, Open Graph, Twitter, and JSON-LD fields per page", async () => {
    const result = await verifyWebsite({
      canonicalUrl: CANONICAL,
      fetchImpl: successfulFetch({
        overrides: (url) => {
          if (url.pathname === "/") {
            const html = pageHtml("/", CANONICAL)
              .replace("<h1>", "<h1>")
              .replace('<link rel="canonical" href="https://provisionless.dev"/>', "")
              .replace("</head>", '<meta property="og:title" content="Wrong"/></head>');
            return responseWithHeaders(html);
          }
          return undefined;
        },
      }),
    });
    expect(result.ok).toBe(false);
    expect(result.checks.find((check) => check.name === "SEO metadata on /")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("canonical: expected https://provisionless.dev"),
    });
    expect(result.checks.find((check) => check.name === "JSON-LD on /")).toMatchObject({
      ok: true,
    });
  });

  it("expects the GA4 CSP origins when analytics verification is enabled", async () => {
    const withAnalytics = await verifyWebsite({
      canonicalUrl: CANONICAL,
      analytics: true,
      fetchImpl: successfulFetch({ analytics: true }),
    });
    expect(withAnalytics.ok).toBe(true);

    const withoutAnalytics = await verifyWebsite({
      canonicalUrl: CANONICAL,
      analytics: true,
      fetchImpl: successfulFetch({ analytics: false }),
    });
    expect(withoutAnalytics.ok).toBe(false);
    expect(
      withoutAnalytics.checks.find((check) => check.name === "security headers on /"),
    ).toMatchObject({ ok: false, detail: expect.stringContaining("Content-Security-Policy") });
  });

  it("captures network errors per check", async () => {
    const result = await verifyWebsite({
      canonicalUrl: CANONICAL,
      fetchImpl: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    });
    expect(result.ok).toBe(false);
    expect(result.checks[0]).toMatchObject({ ok: false, detail: "connect ECONNREFUSED" });
  });
});
