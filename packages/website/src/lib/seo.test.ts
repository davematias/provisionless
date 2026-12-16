import { describe, expect, it } from "vitest";

import {
  BING_VERIFICATION_META,
  HOME_DESCRIPTION,
  HOME_TITLE,
  absoluteUrl,
  buildDocsStructuredData,
  buildHomeStructuredData,
  buildPageMetadata,
  buildRobots,
  buildSitemap,
  buildVerificationMetadata,
  isProductionSite,
  normalizePagePath,
  normalizeSiteUrl,
  safeJsonLdTypes,
  serializeJsonLd,
} from "./seo.ts";
import { GITHUB_URL } from "./site.ts";

const PROD = "https://provisionless.dev";
const PROD_ENV = { NODE_ENV: "production" };

describe("URL helpers", () => {
  it("normalizes site URLs and page paths", () => {
    expect(normalizeSiteUrl(" https://provisionless.dev/// ")).toBe(PROD);
    expect(normalizePagePath("")).toBe("/");
    expect(normalizePagePath("/")).toBe("/");
    expect(normalizePagePath("docs/getting-started/")).toBe("/docs/getting-started");
    expect(absoluteUrl("/", PROD)).toBe(`${PROD}/`);
    expect(absoluteUrl("/docs", `${PROD}/`)).toBe(`${PROD}/docs`);
  });

  it("detects production HTTPS non-local sites only", () => {
    expect(isProductionSite(PROD, PROD_ENV)).toBe(true);
    expect(isProductionSite("https://www.provisionless.dev", PROD_ENV)).toBe(true);
    expect(isProductionSite(PROD, { NODE_ENV: "development" })).toBe(false);
    expect(isProductionSite(PROD, { NODE_ENV: "test" })).toBe(false);
    expect(isProductionSite("http://provisionless.dev", PROD_ENV)).toBe(false);
    expect(isProductionSite("http://localhost:3000", PROD_ENV)).toBe(false);
    expect(isProductionSite("https://staging.local", PROD_ENV)).toBe(false);
    expect(isProductionSite("not a url", PROD_ENV)).toBe(false);
  });
});

describe("buildRobots", () => {
  it("allows crawling and references the sitemap in production", () => {
    expect(buildRobots(PROD, PROD_ENV)).toEqual({
      rules: { userAgent: "*", allow: "/" },
      sitemap: `${PROD}/sitemap.xml`,
      host: PROD,
    });
  });

  it("blocks all crawling outside production", () => {
    for (const env of [{ NODE_ENV: "development" }, { NODE_ENV: "test" }, PROD_ENV]) {
      const result = buildRobots(env === PROD_ENV ? "http://localhost:3000" : PROD, env);
      expect(result).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    }
  });
});

describe("buildSitemap", () => {
  it("includes the landing page and every unique docs page with the canonical URL", () => {
    expect(
      buildSitemap(PROD, [
        "/docs/getting-started",
        "/docs",
        "/docs/agents",
        "/docs",
        "/not-docs",
        "docs/content-api",
      ]),
    ).toEqual([
      { url: `${PROD}/`, changeFrequency: "weekly", priority: 1 },
      { url: `${PROD}/docs`, changeFrequency: "monthly", priority: 0.8 },
      { url: `${PROD}/docs/agents`, changeFrequency: "monthly", priority: 0.6 },
      { url: `${PROD}/docs/content-api`, changeFrequency: "monthly", priority: 0.6 },
      { url: `${PROD}/docs/getting-started`, changeFrequency: "monthly", priority: 0.6 },
    ]);
  });
});

describe("buildVerificationMetadata", () => {
  it("emits Google and Bing verification tokens when configured", () => {
    expect(
      buildVerificationMetadata({
        NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: " google-token ",
        NEXT_PUBLIC_BING_SITE_VERIFICATION: "bing-token",
      }),
    ).toEqual({
      google: "google-token",
      other: { [BING_VERIFICATION_META]: "bing-token" },
    });
  });

  it("returns undefined without tokens and supports either provider alone", () => {
    expect(buildVerificationMetadata({})).toBeUndefined();
    expect(
      buildVerificationMetadata({ NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: " " }),
    ).toBeUndefined();
    expect(buildVerificationMetadata({ NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: "g" })).toEqual({
      google: "g",
    });
    expect(buildVerificationMetadata({ NEXT_PUBLIC_BING_SITE_VERIFICATION: "b" })).toEqual({
      other: { [BING_VERIFICATION_META]: "b" },
    });
  });
});

describe("buildPageMetadata", () => {
  it("builds complete canonical, Open Graph, Twitter, and indexable metadata for production", () => {
    const metadata = buildPageMetadata({
      title: HOME_TITLE,
      absoluteTitle: true,
      description: HOME_DESCRIPTION,
      path: "/",
      siteUrl: PROD,
      env: PROD_ENV,
    });

    expect(metadata).toMatchObject({
      title: { absolute: HOME_TITLE },
      description: HOME_DESCRIPTION,
      alternates: { canonical: `${PROD}/` },
      robots: { index: true, follow: true },
      openGraph: {
        type: "website",
        url: `${PROD}/`,
        siteName: "Provisionless",
        title: HOME_TITLE,
        description: HOME_DESCRIPTION,
        images: [
          {
            url: `${PROD}/social-preview.png`,
            width: 1280,
            height: 640,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: HOME_TITLE,
        description: HOME_DESCRIPTION,
        images: [`${PROD}/social-preview.png`],
      },
    });
  });

  it("uses the title template for docs pages and marks them as articles", () => {
    const metadata = buildPageMetadata({
      title: "Getting started",
      description: "Deploy Provisionless to AWS and create your first content type.",
      path: "/docs/getting-started",
      siteUrl: PROD,
      type: "article",
      env: PROD_ENV,
    });

    expect(metadata).toMatchObject({
      title: "Getting started",
      alternates: { canonical: `${PROD}/docs/getting-started` },
      openGraph: {
        type: "article",
        url: `${PROD}/docs/getting-started`,
        title: "Getting started | Provisionless",
      },
      twitter: { title: "Getting started | Provisionless" },
    });
  });

  it("marks non-production pages noindex", () => {
    const metadata = buildPageMetadata({
      title: "Getting started",
      description: "Deploy Provisionless.",
      path: "/docs/getting-started",
      siteUrl: "http://localhost:3000",
      env: { NODE_ENV: "development" },
    });
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toEqual({
      canonical: "http://localhost:3000/docs/getting-started",
    });
  });
});

describe("structured data", () => {
  it("builds Organization, WebSite, and SoftwareApplication nodes for the landing page", () => {
    const data = buildHomeStructuredData(PROD) as {
      "@context": string;
      "@graph": Array<Record<string, unknown>>;
    };
    expect(data["@context"]).toBe("https://schema.org");
    expect(safeJsonLdTypes(data)).toEqual(["Organization", "WebSite", "SoftwareApplication"]);
    expect(data["@graph"][0]).toMatchObject({
      "@type": "Organization",
      name: "Provisionless",
      url: `${PROD}/`,
      sameAs: [GITHUB_URL],
      logo: { "@type": "ImageObject", url: `${PROD}/icon.svg` },
    });
    expect(data["@graph"][1]).toMatchObject({
      "@type": "WebSite",
      url: `${PROD}/`,
      publisher: { "@id": `${PROD}/#organization` },
    });
    expect(data["@graph"][2]).toMatchObject({
      "@type": "SoftwareApplication",
      name: "Provisionless",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "AWS",
      codeRepository: GITHUB_URL,
    });
  });

  it("builds Article and BreadcrumbList nodes with the docs hierarchy", () => {
    const data = buildDocsStructuredData({
      title: "Getting started",
      description: "Deploy Provisionless.",
      path: "/docs/getting-started",
      siteUrl: PROD,
    }) as { "@graph": Array<Record<string, unknown>> };
    expect(safeJsonLdTypes(data)).toEqual(["Article", "BreadcrumbList"]);
    expect(data["@graph"][0]).toMatchObject({
      "@type": "Article",
      headline: "Getting started",
      url: `${PROD}/docs/getting-started`,
      mainEntityOfPage: `${PROD}/docs/getting-started`,
    });
    expect(data["@graph"][1]).toMatchObject({
      "@type": "BreadcrumbList",
      itemListElement: [
        { position: 1, name: "Home", item: `${PROD}/` },
        { position: 2, name: "Documentation", item: `${PROD}/docs` },
        { position: 3, name: "Getting started", item: `${PROD}/docs/getting-started` },
      ],
    });
  });

  it("uses a two-item breadcrumb for the docs index", () => {
    const data = buildDocsStructuredData({
      title: "Introduction",
      description: "Overview.",
      path: "/docs",
      siteUrl: PROD,
    }) as { "@graph": Array<Record<string, unknown>> };
    expect(data["@graph"][1]?.["itemListElement"]).toHaveLength(2);
  });

  it("serializes JSON-LD safely for script tags", () => {
    const serialized = serializeJsonLd({ text: "</script><x>&\u2028" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).not.toContain("\u2028");
    expect(JSON.parse(serialized)).toEqual({ text: "</script><x>&\u2028" });
  });
});
