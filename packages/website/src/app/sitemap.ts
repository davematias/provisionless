import type { MetadataRoute } from "next";

import { buildSitemap } from "../lib/seo.ts";
import { site } from "../lib/site.ts";
import { source } from "../lib/source.ts";

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap(
    site.siteUrl,
    source.getPages().map((page) => page.url),
  );
}
