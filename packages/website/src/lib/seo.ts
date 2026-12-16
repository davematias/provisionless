import type { Metadata, MetadataRoute } from "next";

import { GITHUB_URL } from "./site.ts";

export const SITE_NAME = "Provisionless";
export const SITE_DESCRIPTION = "A serverless, headless CMS.";
export const HOME_TITLE = "Provisionless — A serverless, headless CMS";
export const HOME_DESCRIPTION =
  "Provisionless is a serverless, headless CMS with a content API, admin app, and CLI that deploy to your own AWS account.";
export const SOCIAL_IMAGE = {
  path: "/social-preview.png",
  width: 1280,
  height: 640,
  alt: "Provisionless — a serverless, headless CMS",
} as const;
export const BING_VERIFICATION_META = "msvalidate.01";

export type SeoEnv = Record<string, string | undefined>;

export function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.trim().replace(/\/+$/, "");
}

export function normalizePagePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed || trimmed === "/") {
    return "/";
  }
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}`;
}

export function absoluteUrl(path: string, siteUrl: string): string {
  const base = normalizeSiteUrl(siteUrl);
  const normalizedPath = path === "/" ? "/" : normalizePagePath(path);
  return `${base}${normalizedPath}`;
}

/**
 * Indexing is enabled only for a production build served from an HTTPS non-local host. Local
 * `next dev`, tests, and local production builds stay out of search indexes.
 */
export function isProductionSite(siteUrl: string, env: SeoEnv = process.env): boolean {
  if (env.NODE_ENV !== "production") {
    return false;
  }
  try {
    const url = new URL(normalizeSiteUrl(siteUrl));
    if (url.protocol !== "https:") {
      return false;
    }
    const host = url.hostname.toLowerCase();
    return !(
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.startsWith("127.")
    );
  } catch {
    return false;
  }
}

export function buildRobots(siteUrl: string, env: SeoEnv = process.env): MetadataRoute.Robots {
  if (!isProductionSite(siteUrl, env)) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  const base = normalizeSiteUrl(siteUrl);
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: absoluteUrl("/sitemap.xml", base),
    host: base,
  };
}

export function buildSitemap(siteUrl: string, docsPaths: readonly string[]): MetadataRoute.Sitemap {
  const base = normalizeSiteUrl(siteUrl);
  const docs = [...new Set(docsPaths.map(normalizePagePath))]
    .filter((path) => path.startsWith("/docs"))
    .sort((a, b) => a.localeCompare(b));
  return [
    {
      url: absoluteUrl("/", base),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...docs.map((path) => ({
      url: absoluteUrl(path, base),
      changeFrequency: "monthly" as const,
      priority: path === "/docs" ? 0.8 : 0.6,
    })),
  ];
}

export function buildVerificationMetadata(env: SeoEnv = process.env): Metadata["verification"] {
  const google = env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
  const bing = env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim();
  if (!google && !bing) {
    return undefined;
  }
  return {
    ...(google ? { google } : {}),
    ...(bing ? { other: { [BING_VERIFICATION_META]: bing } } : {}),
  };
}

export interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  siteUrl: string;
  siteName?: string;
  type?: "website" | "article";
  /** True when the title already contains the site name (landing page). */
  absoluteTitle?: boolean;
  env?: SeoEnv;
}

export function buildPageMetadata(options: PageMetadataOptions): Metadata {
  const base = normalizeSiteUrl(options.siteUrl);
  const siteName = options.siteName ?? SITE_NAME;
  const canonical = absoluteUrl(options.path, base);
  const fullTitle = options.absoluteTitle ? options.title : `${options.title} | ${siteName}`;
  const imageUrl = absoluteUrl(SOCIAL_IMAGE.path, base);
  const indexable = isProductionSite(base, options.env ?? process.env);
  return {
    title: options.absoluteTitle ? { absolute: options.title } : options.title,
    description: options.description,
    alternates: { canonical },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: options.type ?? "website",
      url: canonical,
      siteName,
      title: fullTitle,
      description: options.description,
      images: [
        {
          url: imageUrl,
          width: SOCIAL_IMAGE.width,
          height: SOCIAL_IMAGE.height,
          alt: SOCIAL_IMAGE.alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: options.description,
      images: [imageUrl],
    },
  };
}

export interface DocsStructuredDataOptions {
  title: string;
  description: string;
  path: string;
  siteUrl: string;
  siteName?: string;
}

function organizationNode(siteUrl: string, siteName: string) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    "@type": "Organization",
    "@id": `${base}/#organization`,
    name: siteName,
    url: absoluteUrl("/", base),
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/icon.svg", base),
    },
    sameAs: [GITHUB_URL],
  };
}

/** Structured data for the landing page: Organization, WebSite, and SoftwareApplication. */
export function buildHomeStructuredData(
  siteUrl: string,
  siteName: string = SITE_NAME,
  description: string = SITE_DESCRIPTION,
): Record<string, unknown> {
  const base = normalizeSiteUrl(siteUrl);
  const home = absoluteUrl("/", base);
  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(base, siteName),
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        url: home,
        name: siteName,
        description,
        inLanguage: "en",
        publisher: { "@id": `${base}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${base}/#software`,
        name: siteName,
        description,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "AWS",
        url: home,
        codeRepository: GITHUB_URL,
        license: "https://www.gnu.org/licenses/agpl-3.0.html",
        publisher: { "@id": `${base}/#organization` },
      },
    ],
  };
}

/** Structured data for docs pages: Article and BreadcrumbList. */
export function buildDocsStructuredData(
  options: DocsStructuredDataOptions,
): Record<string, unknown> {
  const base = normalizeSiteUrl(options.siteUrl);
  const siteName = options.siteName ?? SITE_NAME;
  const path = normalizePagePath(options.path);
  const canonical = absoluteUrl(path, base);
  const publisher = {
    "@type": "Organization",
    "@id": `${base}/#organization`,
    name: siteName,
    url: absoluteUrl("/", base),
  };
  const crumbs: Array<{ name: string; item: string }> = [
    { name: "Home", item: absoluteUrl("/", base) },
    { name: "Documentation", item: absoluteUrl("/docs", base) },
  ];
  if (path !== "/docs") {
    crumbs.push({ name: options.title, item: canonical });
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonical}#article`,
        headline: options.title,
        description: options.description,
        url: canonical,
        mainEntityOfPage: canonical,
        inLanguage: "en",
        author: publisher,
        publisher,
        isPartOf: {
          "@type": "WebSite",
          "@id": `${base}/#website`,
          name: siteName,
          url: absoluteUrl("/", base),
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: crumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: crumb.item,
        })),
      },
    ],
  };
}

/** Serializes JSON-LD safely for embedding in a script tag. */
export function serializeJsonLd(value: unknown): string {
  return (JSON.stringify(value) ?? "null")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function safeJsonLdTypes(value: unknown): string[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  const record = value as Record<string, unknown>;
  const graph = Array.isArray(record["@graph"]) ? record["@graph"] : [record];
  const types: string[] = [];
  for (const node of graph) {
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
  return types;
}
