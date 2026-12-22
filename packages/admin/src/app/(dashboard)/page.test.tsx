import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import HomePage from "./page.tsx";

const API = "https://api.example.test";

interface TestContentType {
  slug: string;
  name: string;
  fields: { name: string; type: string; required?: boolean }[];
  createdAt: string;
  updatedAt: string;
}

interface TestEntry {
  type: string;
  id: string;
  values: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const postType: TestContentType = {
  slug: "post",
  name: "Blog post",
  fields: [{ name: "title", type: "string", required: true }],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const pageType: TestContentType = {
  slug: "page",
  name: "Page",
  fields: [{ name: "title", type: "string", required: true }],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const olderEntry: TestEntry = {
  type: "post",
  id: "entry-1",
  values: { title: "Older post" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

const newerEntry: TestEntry = {
  type: "page",
  id: "entry-2",
  values: { title: "Newer page" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-02-01T00:00:00.000Z",
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => handler(String(input), init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function stubDashboard(types: TestContentType[], entriesBySlug: Record<string, TestEntry[]>) {
  return stubFetch(async (url) => {
    if (url === `${API}/content-types`) {
      return jsonResponse({ contentTypes: types });
    }
    if (url.startsWith(`${API}/content/`)) {
      const slug = decodeURIComponent(url.slice(`${API}/content/`.length));
      return jsonResponse({ entries: entriesBySlug[slug] ?? [] });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
}

it("shows a loading state while the dashboard data loads", async () => {
  let resolveTypes: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    resolveTypes = resolve;
  });
  stubFetch(async (url) => {
    if (url === `${API}/content-types`) {
      return pending;
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  render(<HomePage />);

  await screen.findByText("Loading dashboard…");
  resolveTypes?.(jsonResponse({ contentTypes: [] }));
  await screen.findByText("No content types yet");
});

it("shows an error state and lets the admin retry", async () => {
  let attempts = 0;
  stubFetch(async (url) => {
    if (url !== `${API}/content-types`) {
      throw new Error(`Unexpected request: ${url}`);
    }
    attempts += 1;
    if (attempts === 1) {
      return jsonResponse({ error: "Internal error" }, 500);
    }
    return jsonResponse({ contentTypes: [] });
  });
  render(<HomePage />);

  await screen.findByText("Could not load the dashboard. Please try again.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("No content types yet");
});

it("shows an empty state, quick actions, and no placeholder controls", async () => {
  stubDashboard([], {});
  render(<HomePage />);

  await screen.findByText("No content types yet");
  expect(screen.getByRole("link", { name: "New content type" }).getAttribute("href")).toBe(
    "/content-types/new",
  );
  expect(
    screen.getByRole("link", { name: "Create your first content type" }).getAttribute("href"),
  ).toBe("/content-types/new");
  expect(screen.queryByText("Content management is coming soon.")).toBeNull();
  expect(screen.queryByRole("button", { name: "New content" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "New content entry" }));
  const dialog = await screen.findByRole("dialog", { name: "Create a content type first" });
  expect(within(dialog).getByRole("link", { name: "New content type" }).getAttribute("href")).toBe(
    "/content-types/new",
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("links the entry quick action straight to the form for a single content type", async () => {
  stubDashboard([postType], { post: [] });
  render(<HomePage />);

  await screen.findByText("Blog post");
  expect(screen.getByRole("link", { name: "New content entry" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
  expect(screen.queryByRole("button", { name: "New content entry" })).toBeNull();
  expect(
    await screen.findByText("No entries yet. Create your first entry from a content type above."),
  ).toBeDefined();
});

it("shows content types with counts, recent entries, and a type picker for multiple types", async () => {
  stubDashboard([postType, pageType], { post: [olderEntry], page: [newerEntry] });
  render(<HomePage />);

  const viewPost = await screen.findByRole("link", { name: "View entries for Blog post" });
  expect(viewPost.getAttribute("href")).toBe("/content/post");
  expect(screen.getByRole("link", { name: "New entry for Blog post" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
  expect(screen.getByText("post · 1 entry")).toBeDefined();
  expect(screen.getByText("page · 1 entry")).toBeDefined();

  const newer = screen.getByRole("link", { name: "Newer page" });
  expect(newer.getAttribute("href")).toBe("/content/page/entry-2");
  const older = screen.getByRole("link", { name: "Older post" });
  expect(older.getAttribute("href")).toBe("/content/post/entry-1");
  const recentItems = screen.getAllByRole("listitem");
  expect(recentItems[0]?.textContent).toContain("Newer page");
  expect(recentItems[1]?.textContent).toContain("Older post");

  fireEvent.click(screen.getByRole("button", { name: "New content entry" }));
  const dialog = await screen.findByRole("dialog", { name: "New content entry" });
  expect(within(dialog).getByRole("link", { name: "Blog post" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
  expect(within(dialog).getByRole("link", { name: "Page" }).getAttribute("href")).toBe(
    "/content/page/new",
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
