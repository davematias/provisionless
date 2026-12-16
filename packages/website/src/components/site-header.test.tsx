import { ThemeProvider } from "@provisionless/design-system";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...rest
  }: { children: ReactNode; href: string } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { SiteHeader } from "./site-header.tsx";
import { DOCS_URL, GITHUB_URL } from "../lib/site.ts";

afterEach(cleanup);

it("renders the site name, docs and GitHub links, and theme toggle", () => {
  render(
    <ThemeProvider>
      <SiteHeader />
    </ThemeProvider>,
  );

  expect(screen.getByRole("link", { name: "Provisionless" }).getAttribute("href")).toBe("/");
  const docs = screen.getByRole("link", { name: "Docs" });
  expect(docs.getAttribute("href")).toBe(DOCS_URL);
  expect(docs.getAttribute("data-analytics-event")).toBe("docs_cta_click");
  expect(docs.getAttribute("data-analytics-location")).toBe("header");
  const github = screen.getByRole("link", { name: "GitHub" });
  expect(github.getAttribute("href")).toBe(GITHUB_URL);
  expect(github.getAttribute("data-analytics-event")).toBe("outbound_github_click");
  expect(github.getAttribute("data-analytics-location")).toBe("header");
  expect(screen.getByRole("button", { name: "Toggle dark mode" })).toBeDefined();
});
