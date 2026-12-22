import { expect, it, vi } from "vitest";

import { ResponseError, createApiClient } from "./index.ts";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

it("rejects an empty base URL", () => {
  expect(() => createApiClient({ baseUrl: "   " })).toThrow(/non-empty baseUrl/);
  expect(() => createApiClient({ baseUrl: "///" })).toThrow(/non-empty baseUrl/);
});

it("uses the configured base URL, credentials, and headers for generated requests", async () => {
  const fetchApi = vi.fn(async () => jsonResponse({ status: "ok" }));
  const client = createApiClient({
    baseUrl: "https://api.example.com/v1///",
    fetchApi,
    headers: { "x-client": "tests" },
  });

  const result = await client.health.getHealth();

  expect(result).toEqual({ status: "ok" });
  expect(fetchApi).toHaveBeenCalledTimes(1);
  const call = fetchApi.mock.calls[0] as unknown as [string, RequestInit];
  expect(call[0]).toBe("https://api.example.com/v1/health");
  expect(call[1].method).toBe("GET");
  expect(call[1].credentials).toBe("include");
  expect(call[1].headers).toMatchObject({ "x-client": "tests" });
});

it("allows overriding the credentials mode", async () => {
  const fetchApi = vi.fn(async () => jsonResponse({ status: "ok" }));
  const client = createApiClient({
    baseUrl: "https://api.example.com",
    credentials: "same-origin",
    fetchApi,
  });

  await client.health.getHealth();

  const [, init] = fetchApi.mock.calls[0] as unknown as [string, RequestInit];
  expect(init.credentials).toBe("same-origin");
});

it("sends JSON request bodies to the configured path", async () => {
  const fetchApi = vi.fn(async () =>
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
  const client = createApiClient({ baseUrl: "https://api.example.com", fetchApi });

  await client.contentTypes.putContentType({
    slug: "blog",
    putContentTypeRequest: {
      name: "Blog",
      fields: [{ name: "title", type: "string" }],
    },
  });

  const [url, init] = fetchApi.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.example.com/content-types/blog");
  expect(init.method).toBe("PUT");
  expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
  expect(JSON.parse(String(init.body))).toEqual({
    name: "Blog",
    fields: [{ name: "title", type: "string" }],
  });
});

it("parses generated model responses", async () => {
  const fetchApi = vi.fn(async () =>
    jsonResponse(
      {
        entry: {
          id: "entry-1",
          type: "blog",
          values: { title: "Hello" },
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      },
      { status: 201 },
    ),
  );
  const client = createApiClient({ baseUrl: "https://api.example.com", fetchApi });

  const result = await client.content.createContentEntry({
    slug: "blog",
    createContentEntryRequest: { values: { title: "Hello", published: true } },
  });

  const [url, init] = fetchApi.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.example.com/content/blog");
  expect(init.method).toBe("POST");
  expect(JSON.parse(String(init.body))).toEqual({
    values: { title: "Hello", published: true },
  });
  expect(result.entry).toMatchObject({ id: "entry-1", type: "blog" });
});

it("throws a ResponseError with the API response for error statuses", async () => {
  const fetchApi = vi.fn(async () =>
    jsonResponse({ error: "Invalid credentials" }, { status: 401 }),
  );
  const client = createApiClient({ baseUrl: "https://api.example.com", fetchApi });

  const error = await client.auth
    .login({ loginRequest: { username: "admin", password: "wrong" } })
    .catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(ResponseError);
  const responseError = error as ResponseError;
  expect(responseError.response.status).toBe(401);
  await expect(responseError.response.json()).resolves.toEqual({ error: "Invalid credentials" });
});
