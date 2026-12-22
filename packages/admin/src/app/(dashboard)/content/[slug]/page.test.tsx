import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  params: { slug: "post" } as { slug: string },
}));

vi.mock("next/navigation", () => ({
  useParams: () => navigation.params,
}));

import ContentEntriesPage from "./page.tsx";

const API = "https://api.example.test";

const contentType = {
  slug: "post",
  name: "Post",
  fields: [
    { name: "title", type: "string", required: true },
    { name: "published", type: "boolean" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

interface TestEntry {
  type: string;
  id: string;
  values: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const entry: TestEntry = {
  type: "post",
  id: "entry-1",
  values: { title: "Hello", published: false },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
  navigation.params = { slug: "post" };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubEntriesFetch(
  entries: TestEntry[],
  handler?: (url: string, init?: RequestInit) => Promise<Response> | undefined,
) {
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const handled = handler?.(url, init);
    if (handled) {
      return handled;
    }
    if (url.endsWith("/content-types/post")) {
      return new Response(JSON.stringify({ contentType }));
    }
    return new Response(JSON.stringify({ entries }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("shows readable entry summaries with links to edit and create", async () => {
  stubEntriesFetch([entry]);
  render(<ContentEntriesPage />);

  await screen.findByText("Hello");
  expect(screen.getByRole("heading", { name: "Post entries" })).toBeDefined();
  expect(screen.queryByText('{"title":"Hello","published":false}')).toBeNull();
  expect(screen.getByText("2026-01-02")).toBeDefined();
  expect(screen.getByRole("link", { name: "New entry" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
  expect(screen.getByRole("link", { name: "Edit" }).getAttribute("href")).toBe(
    "/content/post/entry-1",
  );
  expect(screen.getByRole("button", { name: "Delete entry Hello" })).toBeDefined();
});

it("falls back to the entry id when no text value is available", async () => {
  stubEntriesFetch([
    {
      ...entry,
      id: "entry-boolean-only",
      values: { published: true },
    },
  ]);
  render(<ContentEntriesPage />);

  await screen.findByText("entry-boolean-only");
  expect(screen.getByRole("link", { name: "Edit" }).getAttribute("href")).toBe(
    "/content/post/entry-boolean-only",
  );
});

it("shows an empty state", async () => {
  stubEntriesFetch([]);
  render(<ContentEntriesPage />);

  await screen.findByText("No entries yet.");
});

it("cancels entry deletion without making a request", async () => {
  const fetchMock = stubEntriesFetch([entry]);
  render(<ContentEntriesPage />);

  await screen.findByText("Hello");
  fireEvent.click(screen.getByRole("button", { name: "Delete entry Hello" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete entry" });
  expect(dialog.textContent).toContain("Hello");
  expect(dialog.textContent).toContain("cannot be undone");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText("Hello")).toBeDefined();
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
});

it("deletes an entry after confirmation and shows the empty state for the last entry", async () => {
  const fetchMock = stubEntriesFetch([entry], (url, init) => {
    if (init?.method === "DELETE" && url.endsWith("/content/post/entry-1")) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }
    return undefined;
  });
  render(<ContentEntriesPage />);

  await screen.findByText("Hello");
  fireEvent.click(screen.getByRole("button", { name: "Delete entry Hello" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete entry" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete entry" }));

  await screen.findByText('Deleted entry "Hello".');
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText("No entries yet.")).toBeDefined();
  expect(screen.queryByText("Hello")).toBeNull();
  const deletion = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
  expect(deletion?.[0]).toBe(`${API}/content/post/entry-1`);
  expect(deletion?.[1]).toMatchObject({ method: "DELETE", credentials: "include" });
});

it("shows failure feedback and keeps the entry when deletion fails", async () => {
  stubEntriesFetch([entry], (url, init) => {
    if (init?.method === "DELETE" && url.endsWith("/content/post/entry-1")) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: "Internal server error" }), { status: 500 }),
      );
    }
    return undefined;
  });
  render(<ContentEntriesPage />);

  await screen.findByText("Hello");
  fireEvent.click(screen.getByRole("button", { name: "Delete entry Hello" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete entry" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete entry" }));

  await within(dialog).findByText("Could not delete the entry. Please try again.");
  expect(screen.getByRole("dialog", { name: "Delete entry" })).toBeDefined();
  expect(screen.getByText("Hello")).toBeDefined();
});
