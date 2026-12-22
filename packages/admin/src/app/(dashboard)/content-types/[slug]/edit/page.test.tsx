import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  params: { slug: "post" } as { slug: string },
}));

vi.mock("next/navigation", () => ({
  useParams: () => navigation.params,
  useRouter: () => ({ push: navigation.push, refresh: navigation.refresh }),
}));

import EditContentTypePage from "./page.tsx";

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

const entry = {
  type: "post",
  id: "entry-1",
  values: { title: "Hello", published: false },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
  navigation.push.mockReset();
  navigation.refresh.mockReset();
  navigation.params = { slug: "post" };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => handler(String(input), init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("loads an existing content type and saves updates", async () => {
  const fetchMock = stubFetch(async (url, init) => {
    if (url.endsWith("/content/post")) {
      return new Response(JSON.stringify({ entries: [] }));
    }
    if (init?.method === "PUT") {
      return new Response(JSON.stringify({ contentType: { ...contentType, name: "Blog post" } }));
    }
    return new Response(JSON.stringify({ contentType }));
  });
  render(<EditContentTypePage />);

  const slug = (await screen.findByLabelText("Slug")) as HTMLInputElement;
  expect(slug.value).toBe("post");
  expect(slug.disabled).toBe(true);
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Post");
  expect((screen.getAllByLabelText("Field name")[0] as HTMLInputElement).value).toBe("title");
  expect(screen.getByRole("link", { name: "View entries" }).getAttribute("href")).toBe(
    "/content/post",
  );
  expect(screen.getByRole("link", { name: "New entry" }).getAttribute("href")).toBe(
    "/content/post/new",
  );

  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Blog post" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/content-types/post/edit"));
  const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
  expect(put?.[0]).toBe(`${API}/content-types/post`);
  expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({ name: "Blog post" });
});

it("shows a read-only message instead of the editor when the content type has entries", async () => {
  stubFetch(async (url) => {
    if (url.endsWith("/content/post")) {
      return new Response(JSON.stringify({ entries: [entry] }));
    }
    return new Response(JSON.stringify({ contentType }));
  });
  render(<EditContentTypePage />);

  await screen.findByText(/has 1 entry and cannot be edited while entries exist/);
  expect(screen.getByRole("link", { name: "View entries" }).getAttribute("href")).toBe(
    "/content/post",
  );
  expect(screen.getByRole("link", { name: "New entry" }).getAttribute("href")).toBe(
    "/content/post/new",
  );
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  expect(screen.queryByLabelText("Name")).toBeNull();
});

it("shows a clear error when saving is rejected because the content type became in use", async () => {
  stubFetch(async (url, init) => {
    if (url.endsWith("/content/post")) {
      return new Response(JSON.stringify({ entries: [] }));
    }
    if (init?.method === "PUT") {
      return new Response(
        JSON.stringify({ error: "Content type has entries and cannot be edited" }),
        { status: 409 },
      );
    }
    return new Response(JSON.stringify({ contentType }));
  });
  render(<EditContentTypePage />);

  await screen.findByLabelText("Slug");
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Blog post" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await screen.findByText("This content type cannot be edited while it has entries.");
  expect(navigation.push).not.toHaveBeenCalled();
});

it("shows a not-found message for an unknown slug", async () => {
  stubFetch(
    async () => new Response(JSON.stringify({ error: "Content type not found" }), { status: 404 }),
  );
  render(<EditContentTypePage />);

  await screen.findByText("Content type not found.");
});
