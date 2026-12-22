import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import ContentEntriesIndexPage from "./page.tsx";

const API = "https://api.example.test";

const contentType = {
  slug: "post",
  name: "Post",
  fields: [{ name: "title", type: "string", required: true }],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("lists content types with links to view and create entries", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.endsWith("/content-types")) {
        return new Response(JSON.stringify({ contentTypes: [contentType] }));
      }
      return new Response(JSON.stringify({ entries: [] }));
    }),
  );
  render(<ContentEntriesIndexPage />);

  await screen.findByRole("heading", { name: "Content entries" });
  expect(screen.getByRole("link", { name: "View entries for Post" }).getAttribute("href")).toBe(
    "/content/post",
  );
  expect(screen.getByRole("link", { name: "New entry for Post" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
});

it("shows a create-content-type prompt when there are no content types", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ contentTypes: [] }))),
  );
  render(<ContentEntriesIndexPage />);

  await screen.findByText("No content types yet");
  expect(screen.getByRole("link", { name: "New content type" }).getAttribute("href")).toBe(
    "/content-types/new",
  );
});
