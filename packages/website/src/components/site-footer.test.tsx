import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { SiteFooter } from "./site-footer.tsx";
import { DOCS_URL, GITHUB_URL } from "../lib/site.ts";

afterEach(cleanup);

it("links to the docs and GitHub repository", () => {
  render(<SiteFooter />);

  expect(screen.getByRole("link", { name: "Docs" }).getAttribute("href")).toBe(DOCS_URL);
  expect(screen.getByRole("link", { name: "GitHub" }).getAttribute("href")).toBe(GITHUB_URL);
});
