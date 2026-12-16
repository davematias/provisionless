import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { SiteFooter } from "./site-footer.tsx";
import { DOCS_URL, GITHUB_URL } from "../lib/site.ts";

afterEach(cleanup);

it("links to the docs and GitHub repository with analytics attributes", () => {
  render(<SiteFooter />);

  const docs = screen.getByRole("link", { name: "Docs" });
  expect(docs.getAttribute("href")).toBe(DOCS_URL);
  expect(docs.getAttribute("data-analytics-event")).toBe("docs_cta_click");
  expect(docs.getAttribute("data-analytics-location")).toBe("footer");
  const github = screen.getByRole("link", { name: "GitHub" });
  expect(github.getAttribute("href")).toBe(GITHUB_URL);
  expect(github.getAttribute("data-analytics-event")).toBe("outbound_github_click");
  expect(github.getAttribute("data-analytics-location")).toBe("footer");
  expect(screen.queryByRole("button", { name: "Cookie settings" })).toBeNull();
});

it("shows cookie settings when consent-gated analytics is enabled", () => {
  render(<SiteFooter showCookieSettings />);
  expect(screen.getByRole("button", { name: "Cookie settings" })).toBeDefined();
});
