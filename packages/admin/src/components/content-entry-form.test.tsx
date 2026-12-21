import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push, refresh: navigation.refresh }),
}));

import ContentEntryForm from "./content-entry-form.tsx";
import type { ContentEntry, ContentType } from "../lib/content.ts";

const API = "https://api.example.test";

const contentType: ContentType = {
  slug: "event",
  name: "Event",
  fields: [
    { name: "title", type: "string", required: true },
    { name: "startsOn", type: "date", required: true },
    { name: "window", type: "date-interval" },
    { name: "notes", type: "markdown" },
    { name: "published", type: "boolean" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const entry: ContentEntry = {
  type: "event",
  id: "entry-1",
  values: {
    title: "Existing",
    startsOn: "2026-12-21",
    window: { start: "2026-12-10", end: "2026-12-20" },
    notes: "# Old\n\nLine one\nLine two",
    published: true,
  },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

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

it("creates an entry with date, date-interval, and Markdown values", async () => {
  const fetchMock = stubFetch(
    async () =>
      new Response(JSON.stringify({ entry: { ...entry, id: "entry-new" } }), { status: 201 }),
  );
  render(<ContentEntryForm contentType={contentType} />);

  fireEvent.change(screen.getByLabelText("title *"), { target: { value: "Launch" } });
  fireEvent.change(screen.getByLabelText("startsOn *"), {
    target: { value: "2026-12-21" },
  });
  fireEvent.change(screen.getByLabelText("Start date"), {
    target: { value: "2026-12-10" },
  });
  fireEvent.change(screen.getByLabelText("End date"), {
    target: { value: "2026-12-20" },
  });
  fireEvent.change(screen.getByLabelText("notes"), {
    target: { value: "# Agenda\n\n- Intro\n- Demo" },
  });
  fireEvent.click(screen.getByLabelText("published"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content/event"));
  const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
  expect(post?.[0]).toBe(`${API}/content/event`);
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({
    values: {
      title: "Launch",
      startsOn: "2026-12-21",
      window: { start: "2026-12-10", end: "2026-12-20" },
      notes: "# Agenda\n\n- Intro\n- Demo",
      published: true,
    },
  });
});

it("omits blank optional date and date-interval fields from the request", async () => {
  const optionalType: ContentType = {
    ...contentType,
    fields: [
      { name: "startsOn", type: "date" },
      { name: "window", type: "date-interval" },
    ],
  };
  const fetchMock = stubFetch(async () => new Response(JSON.stringify({ entry }), { status: 201 }));
  render(<ContentEntryForm contentType={optionalType} />);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content/event"));
  const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({ values: {} });
});

it("prefills new field controls and saves edited dates, ranges, and Markdown", async () => {
  const fetchMock = stubFetch(async () => new Response(JSON.stringify({ entry }), { status: 200 }));
  render(<ContentEntryForm contentType={contentType} entry={entry} />);

  const dateInput = screen.getByLabelText("startsOn *") as HTMLInputElement;
  const startInput = screen.getByLabelText("Start date") as HTMLInputElement;
  const endInput = screen.getByLabelText("End date") as HTMLInputElement;
  const notesInput = screen.getByLabelText("notes") as HTMLTextAreaElement;

  expect(dateInput.value).toBe("2026-12-21");
  expect(startInput.value).toBe("2026-12-10");
  expect(endInput.value).toBe("2026-12-20");
  expect(notesInput.value).toBe("# Old\n\nLine one\nLine two");
  expect((screen.getByLabelText("published") as HTMLInputElement).checked).toBe(true);

  fireEvent.change(dateInput, { target: { value: "2026-12-22" } });
  fireEvent.change(startInput, { target: { value: "2026-12-11" } });
  fireEvent.change(endInput, { target: { value: "2026-12-19" } });
  fireEvent.change(notesInput, { target: { value: "# Updated\n\nNew **body**" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content/event"));
  const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
  expect(put?.[0]).toBe(`${API}/content/event/entry-1`);
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({
    values: {
      title: "Existing",
      startsOn: "2026-12-22",
      window: { start: "2026-12-11", end: "2026-12-19" },
      notes: "# Updated\n\nNew **body**",
      published: true,
    },
  });
});

it("maps API validation errors back to the new controls", async () => {
  stubFetch(
    async () =>
      new Response(
        JSON.stringify({
          error: "Invalid content entry",
          errors: [
            { field: "startsOn", message: "Expected a valid date in YYYY-MM-DD format" },
            {
              field: "window",
              message: "Date interval end must be on or after the start date",
            },
            { field: "notes", message: "Expected a Markdown string" },
          ],
        }),
        { status: 400 },
      ),
  );
  render(<ContentEntryForm contentType={contentType} />);

  fireEvent.change(screen.getByLabelText("title *"), { target: { value: "Launch" } });
  fireEvent.change(screen.getByLabelText("startsOn *"), {
    target: { value: "2026-02-30" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await screen.findByText("Expected a valid date in YYYY-MM-DD format");
  expect(screen.getByText("Date interval end must be on or after the start date")).toBeDefined();
  expect(screen.getByText("Expected a Markdown string")).toBeDefined();

  expect(screen.getByLabelText("startsOn *").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByLabelText("Start date").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByLabelText("End date").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByLabelText("notes").getAttribute("aria-invalid")).toBe("true");
  expect(navigation.push).not.toHaveBeenCalled();
});
