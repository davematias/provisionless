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
  expect(screen.getByRole("link", { name: "View on GitHub" }).getAttribute("href")).toBe(
    GITHUB_URL,
  );
  expect(screen.getByRole("link", { name: "Read the docs" }).getAttribute("href")).toBe(DOCS_URL);
});

it("renders the feature cards", () => {
  render(<HomePage />);

  expect(screen.getByText("Serverless by default")).toBeDefined();
  expect(screen.getByText("Headless content API")).toBeDefined();
  expect(screen.getByText("Typed content models")).toBeDefined();
});
