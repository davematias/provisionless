import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push, refresh: navigation.refresh }),
}));

import ContentTypeEditor from "./content-type-editor.tsx";

const API = "https://api.example.test";

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
  navigation.push.mockReset();
  navigation.refresh.mockReset();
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

function fillNewType() {
  fireEvent.change(screen.getByLabelText("Slug"), { target: { value: "post" } });
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Post" } });
  fireEvent.change(screen.getByLabelText("Field name"), { target: { value: "title" } });
}

it("creates a content type with dynamic fields", async () => {
  const fetchMock = stubFetch(
    async () =>
      new Response(
        JSON.stringify({
          contentType: {
            slug: "post",
            name: "Post",
            fields: [{ name: "title", type: "string", required: true }],
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
        { status: 200 },
      ),
  );
  render(<ContentTypeEditor />);

  fillNewType();
  fireEvent.click(screen.getByLabelText("Required"));
  fireEvent.click(screen.getByRole("button", { name: "Add field" }));
  fireEvent.change(screen.getAllByLabelText("Field name")[1] as HTMLElement, {
    target: { value: "published" },
  });
  fireEvent.change(screen.getAllByLabelText("Type")[1] as HTMLElement, {
    target: { value: "boolean" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content-types/post/edit"));
  expect(fetchMock).toHaveBeenCalledWith(`${API}/content-types/post`, {
    credentials: "include",
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Post",
      fields: [
        { name: "title", type: "string", required: true },
        { name: "published", type: "boolean", required: false },
      ],
    }),
  });
});

it("offers all field types and preserves existing new field types while editing", async () => {
  const fetchMock = stubFetch(
    async () =>
      new Response(
        JSON.stringify({
          contentType: {
            slug: "event",
            name: "Event",
            fields: [
              { name: "startsOn", type: "date", required: true },
              { name: "window", type: "date-interval" },
              { name: "notes", type: "markdown" },
            ],
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
        { status: 200 },
      ),
  );
  render(
    <ContentTypeEditor
      initial={{
        slug: "event",
        name: "Event",
        fields: [
          { name: "startsOn", type: "date", required: true },
          { name: "window", type: "date-interval" },
          { name: "notes", type: "markdown" },
        ],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }}
    />,
  );

  const selects = screen.getAllByLabelText("Type") as HTMLSelectElement[];
  expect(Array.from(selects[0]!.options).map((option) => option.textContent)).toEqual([
    "String",
    "Boolean",
    "Date",
    "Date interval",
    "Multi-line text (Markdown)",
  ]);
  expect(selects.map((select) => select.value)).toEqual(["date", "date-interval", "markdown"]);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content-types/event/edit"));
  const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
  expect(put?.[0]).toBe(`${API}/content-types/event`);
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({
    name: "Event",
    fields: [
      { name: "startsOn", type: "date", required: true },
      { name: "window", type: "date-interval", required: false },
      { name: "notes", type: "markdown", required: false },
    ],
  });
});

it("saves date, date-interval, and markdown field types for a new content type", async () => {
  const fetchMock = stubFetch(
    async () =>
      new Response(
        JSON.stringify({
          contentType: {
            slug: "event",
            name: "Event",
            fields: [
              { name: "title", type: "string", required: true },
              { name: "startsOn", type: "date" },
              { name: "window", type: "date-interval" },
              { name: "notes", type: "markdown" },
            ],
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        }),
        { status: 200 },
      ),
  );
  render(<ContentTypeEditor />);

  fillNewType();
  fireEvent.change(screen.getByLabelText("Slug"), { target: { value: "event" } });
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Event" } });
  fireEvent.click(screen.getByLabelText("Required"));
  const nextFields: Array<{ name: string; type: string }> = [
    { name: "startsOn", type: "date" },
    { name: "window", type: "date-interval" },
    { name: "notes", type: "markdown" },
  ];
  nextFields.forEach((field, offset) => {
    fireEvent.click(screen.getByRole("button", { name: "Add field" }));
    const index = offset + 1;
    fireEvent.change(screen.getAllByLabelText("Field name")[index] as HTMLElement, {
      target: { value: field.name },
    });
    fireEvent.change(screen.getAllByLabelText("Type")[index] as HTMLElement, {
      target: { value: field.type },
    });
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content-types/event/edit"));
  const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({
    name: "Event",
    fields: [
      { name: "title", type: "string", required: true },
      { name: "startsOn", type: "date", required: false },
      { name: "window", type: "date-interval", required: false },
      { name: "notes", type: "markdown", required: false },
    ],
  });
});

it("shows field errors returned by the API", async () => {
  stubFetch(
    async () =>
      new Response(
        JSON.stringify({
          error: "Invalid content type",
          errors: [{ field: "slug", message: "Slug is invalid" }],
        }),
        { status: 400 },
      ),
  );
  render(<ContentTypeEditor />);

  fillNewType();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await screen.findByText("slug: Slug is invalid");
  expect(navigation.push).not.toHaveBeenCalled();
});
