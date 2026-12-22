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

import HomePage from "./page.tsx";
import { DOCS_URL, GITHUB_URL } from "../lib/site.ts";

afterEach(cleanup);

it("renders the hero and links to GitHub and the docs", () => {
  render(<HomePage />);

  expect(
    screen.getByRole("heading", { name: "Content management, without the servers" }),
  ).toBeDefined();
  const github = screen.getByRole("link", { name: "View on GitHub" });
  expect(github.getAttribute("href")).toBe(GITHUB_URL);
  expect(github.getAttribute("data-analytics-event")).toBe("outbound_github_click");
  expect(github.getAttribute("data-analytics-location")).toBe("home_hero");
  const docs = screen.getByRole("link", { name: "Read the docs" });
  expect(docs.getAttribute("href")).toBe(DOCS_URL);
  expect(docs.getAttribute("data-analytics-event")).toBe("docs_cta_click");
  expect(docs.getAttribute("data-analytics-location")).toBe("home_hero");
});

it("renders the feature cards", () => {
  render(<HomePage />);

  expect(screen.getByText("Serverless by default")).toBeDefined();
  expect(screen.getByText("Headless content API")).toBeDefined();
  expect(screen.getByText("Typed content models")).toBeDefined();
  expect(screen.getByText("Typed API client")).toBeDefined();
});
