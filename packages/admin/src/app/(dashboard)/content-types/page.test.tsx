import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import ContentTypesPage from "./page.tsx";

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

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetch(implementation: (input: unknown, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("lists content types with edit and entries links", async () => {
  stubFetch(
    async () => new Response(JSON.stringify({ contentTypes: [contentType] }), { status: 200 }),
  );
  render(<ContentTypesPage />);

  await screen.findByText("Post");
  expect(screen.getByRole("heading", { name: "Content types" })).toBeDefined();
  expect(screen.getByText("post")).toBeDefined();
  expect(screen.getByText("2")).toBeDefined();
  expect(screen.getByRole("link", { name: "Edit" }).getAttribute("href")).toBe(
    "/content-types/post/edit",
  );
  expect(screen.getByRole("link", { name: "View entries for Post" }).getAttribute("href")).toBe(
    "/content/post",
  );
  expect(screen.getByRole("link", { name: "New entry for Post" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
  expect(screen.getByRole("button", { name: "Delete post" })).toBeDefined();
  expect(screen.getByRole("link", { name: "New content type" }).getAttribute("href")).toBe(
    "/content-types/new",
  );
});

it("asks for confirmation before deleting a content type and cancels cleanly", async () => {
  const fetchMock = stubFetch(
    async () => new Response(JSON.stringify({ contentTypes: [contentType] }), { status: 200 }),
  );
  render(<ContentTypesPage />);

  await screen.findByText("Post");
  fireEvent.click(screen.getByRole("button", { name: "Delete post" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete content type" });
  expect(dialog.textContent).toContain("permanently deletes all content entries");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText("Post")).toBeDefined();
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
});

it("deletes a content type after confirmation and removes it from the list", async () => {
  const fetchMock = stubFetch(async (_input: unknown, init?: RequestInit) => {
    if (init?.method === "DELETE") {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ contentTypes: [contentType] }), { status: 200 });
  });
  render(<ContentTypesPage />);

  await screen.findByText("Post");
  fireEvent.click(screen.getByRole("button", { name: "Delete post" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete content type" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete content type" }));

  await screen.findByText("Deleted content type post.");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(
    screen.getByText("No content types yet. Create one to start adding entries."),
  ).toBeDefined();
  const deletion = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
  expect(deletion?.[0]).toBe(`${API}/content-types/post`);
  expect(deletion?.[1]).toMatchObject({ method: "DELETE", credentials: "include" });
});

it("shows an error and keeps the content type when deletion fails", async () => {
  stubFetch(async (_input: unknown, init?: RequestInit) => {
    if (init?.method === "DELETE") {
      return new Response(JSON.stringify({ error: "Internal server error" }), { status: 500 });
    }
    return new Response(JSON.stringify({ contentTypes: [contentType] }), { status: 200 });
  });
  render(<ContentTypesPage />);

  await screen.findByText("Post");
  fireEvent.click(screen.getByRole("button", { name: "Delete post" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete content type" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete content type" }));

  await within(dialog).findByText("Could not delete the content type. Please try again.");
  expect(screen.getByRole("dialog", { name: "Delete content type" })).toBeDefined();
  expect(screen.getByText("Post")).toBeDefined();
});

it("shows an empty state", async () => {
  stubFetch(async () => new Response(JSON.stringify({ contentTypes: [] }), { status: 200 }));
  render(<ContentTypesPage />);

  await screen.findByText("No content types yet. Create one to start adding entries.");
});

it("shows a permission error for non-admin users", async () => {
  stubFetch(async () => new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }));
  render(<ContentTypesPage />);

  await screen.findByText("Only administrators can manage content types.");
});
