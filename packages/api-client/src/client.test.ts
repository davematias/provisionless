import { expect, it, vi } from "vitest";

import { createApiClient } from "./index.ts";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function requestFrom(call: [Request] | undefined): Request {
  if (!call?.[0]) {
    throw new Error("Expected fetch to be called with a Request.");
  }
  return call[0];
}

it("rejects an empty base URL", () => {
  expect(() => createApiClient({ baseUrl: "   " })).toThrow(/non-empty baseUrl/);
  expect(() => createApiClient({ baseUrl: "///" })).toThrow(/non-empty baseUrl/);
});

it("uses the configured base URL, credentials, and headers for requests", async () => {
  const fetch = vi.fn(async (_request: Request) => jsonResponse({ status: "ok" }));
  const client = createApiClient({
    baseUrl: "https://api.example.com/v1///",
    fetch,
    headers: { "x-client": "tests" },
  });

  const result = await client.GET("/health");

  expect(result.error).toBeUndefined();
  expect(result.data).toEqual({ status: "ok" });
  expect(result.response.status).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(1);
  const request = requestFrom(fetch.mock.calls[0] as [Request] | undefined);
  expect(request.url).toBe("https://api.example.com/v1/health");
  expect(request.method).toBe("GET");
  expect(request.credentials).toBe("include");
  expect(request.headers.get("x-client")).toBe("tests");
});

it("allows overriding the credentials mode", async () => {
  const fetch = vi.fn(async (_request: Request) => jsonResponse({ status: "ok" }));
  const client = createApiClient({
    baseUrl: "https://api.example.com",
    credentials: "same-origin",
    fetch,
  });

  await client.GET("/health");

  const request = requestFrom(fetch.mock.calls[0] as [Request] | undefined);
  expect(request.credentials).toBe("same-origin");
});

it("sends JSON request bodies to the configured path", async () => {
  const fetch = vi.fn(async (_request: Request) =>
    jsonResponse({
      contentType: {
        slug: "blog",
        name: "Blog",
        fields: [],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    }),
  );
  const client = createApiClient({ baseUrl: "https://api.example.com", fetch });

  const result = await client.PUT("/content-types/{slug}", {
    params: { path: { slug: "blog" } },
    body: {
      name: "Blog",
      fields: [{ name: "title", type: "string" }],
    },
  });

  const request = requestFrom(fetch.mock.calls[0] as [Request] | undefined);
  expect(request.url).toBe("https://api.example.com/content-types/blog");
  expect(request.method).toBe("PUT");
  expect(request.headers.get("content-type")).toBe("application/json");
  expect(await request.json()).toEqual({
    name: "Blog",
    fields: [{ name: "title", type: "string" }],
  });
  expect(result.data?.contentType).toMatchObject({ slug: "blog", name: "Blog" });
});

it("preserves string, boolean, and date-interval entry values in requests and responses", async () => {
  const values = {
    title: "Hello",
    published: true,
    range: { start: "2026-01-01", end: "2026-01-02" },
  };
  const fetch = vi.fn(async (_request: Request) =>
    jsonResponse(
      {
        entry: {
          type: "blog",
          id: "entry-1",
          values,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      },
      { status: 201 },
    ),
  );
  const client = createApiClient({ baseUrl: "https://api.example.com", fetch });

  const result = await client.POST("/content/{slug}", {
    params: { path: { slug: "blog" } },
    body: { values },
  });

  const request = requestFrom(fetch.mock.calls[0] as [Request] | undefined);
  expect(request.url).toBe("https://api.example.com/content/blog");
  expect(request.method).toBe("POST");
  expect(await request.json()).toEqual({ values });
  expect(result.data?.entry).toMatchObject({ id: "entry-1", type: "blog", values });
});

it("returns typed API errors without throwing", async () => {
  const fetch = vi.fn(async (_request: Request) =>
    jsonResponse({ error: "Invalid credentials" }, { status: 401 }),
  );
  const client = createApiClient({ baseUrl: "https://api.example.com", fetch });

  const result = await client.POST("/auth/login", {
    body: { username: "admin", password: "wrong" },
  });

  expect(result.data).toBeUndefined();
  expect(result.error).toEqual({ error: "Invalid credentials" });
  expect(result.response.status).toBe(401);
});
