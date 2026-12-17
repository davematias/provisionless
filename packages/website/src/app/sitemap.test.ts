import { expect, it, vi } from "vitest";

vi.mock("../lib/source.ts", () => ({
  source: {
    getPages: () => [
      { url: "/docs" },
      { url: "/docs/getting-started" },
      { url: "/docs/cli" },
      { url: "/docs/cli/deploy" },
      { url: "/docs/content-api" },
    ],
  },
}));

vi.mock("../lib/site.ts", () => ({
  site: {
    name: "Provisionless",
    description: "A serverless, headless CMS.",
    githubUrl: "https://github.com/davematias/provisionless",
    siteUrl: "https://provisionless.dev",
  },
}));

import robots from "./robots.ts";
import sitemap from "./sitemap.ts";

it("builds the sitemap from the landing page and docs source", () => {
  expect(sitemap().map((entry) => entry.url)).toEqual([
    "https://provisionless.dev/",
    "https://provisionless.dev/docs",
    "https://provisionless.dev/docs/cli",
    "https://provisionless.dev/docs/cli/deploy",
    "https://provisionless.dev/docs/content-api",
    "https://provisionless.dev/docs/getting-started",
  ]);
});

it("builds a robots route from the current environment", () => {
  expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
});
