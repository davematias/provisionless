import { expect, it } from "vitest";

import { generateTools, type OpenApiDocument, type ToolDefinition } from "./openapi.ts";
import { callOperation } from "./proxy.ts";

function tools(): Map<string, ToolDefinition> {
  const document: OpenApiDocument = {
    paths: {
      "/health": {
        get: { operationId: "getHealth", summary: "Liveness check" },
      },
      "/content/{slug}": {
        post: {
          operationId: "createContentEntry",
          summary: "Create a content entry",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "draft", in: "query", schema: { type: "boolean" } },
            { name: "tag", in: "query", schema: { type: "array", items: { type: "string" } } },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { values: { type: "object" } },
                  required: ["values"],
                },
              },
            },
          },
        },
      },
      "/content/{slug}/{id}": {
        delete: {
          operationId: "deleteContentEntry",
          summary: "Delete a content entry",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "id", in: "path", required: true, schema: { type: "string" } },
          ],
        },
      },
    },
  };
  return new Map(generateTools(document).map((definition) => [definition.tool.name, definition]));
}

function tool(name: string): ToolDefinition {
  const definition = tools().get(name);
  if (!definition) {
    throw new Error(`missing fixture tool ${name}`);
  }
  return definition;
}

it("sends path, query, body, and the session cookie", async () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ entry: { id: "1" } }), {
      status: 201,
      headers: { "content-type": "application/json" },
    });
  };

  const result = await callOperation(
    { apiUrl: "https://api.example.com/base/", token: "session-token", fetch: fetchImpl },
    tool("provisionless_create_content_entry"),
    { slug: "ice cream", draft: true, values: { flavor: "vanilla" } },
  );

  expect(calls).toHaveLength(1);
  expect(calls[0]?.url).toBe("https://api.example.com/base/content/ice%20cream?draft=true");
  expect(calls[0]?.init?.method).toBe("POST");
  expect(calls[0]?.init?.headers).toMatchObject({
    cookie: "provisionless_session=session-token",
    "content-type": "application/json",
  });
  expect(calls[0]?.init?.body).toBe(JSON.stringify({ values: { flavor: "vanilla" } }));
  expect(result.isError).toBeUndefined();
  expect(result.content).toEqual([{ type: "text", text: JSON.stringify({ entry: { id: "1" } }) }]);
});

it("sends array query parameters as repeated values", async () => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    calls.push(String(input));
    return new Response("{}", { status: 200 });
  };

  await callOperation(
    { apiUrl: "https://api.example.com", token: "t", fetch: fetchImpl },
    tool("provisionless_create_content_entry"),
    { slug: "post", tag: ["one", "two"], values: {} },
  );

  expect(calls[0]).toBe("https://api.example.com/content/post?tag=one&tag=two");
});

it("returns API errors as tool errors", async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      statusText: "Unauthorized",
      headers: { "content-type": "application/json" },
    });

  const result = await callOperation(
    { apiUrl: "https://api.example.com", token: "t", fetch: fetchImpl },
    tool("provisionless_create_content_entry"),
    { slug: "post", values: {} },
  );

  expect(result.isError).toBe(true);
  expect(result.content).toEqual([
    { type: "text", text: 'HTTP 401 Unauthorized\n{"error":"Unauthorized"}' },
  ]);
});

it("reports timeouts as tool errors", async () => {
  const fetchImpl: typeof fetch = async () => {
    const error = new Error("The operation timed out");
    error.name = "TimeoutError";
    throw error;
  };

  const result = await callOperation(
    { apiUrl: "https://api.example.com", token: "t", timeoutMs: 25, fetch: fetchImpl },
    tool("provisionless_get_health"),
    {},
  );

  expect(result.isError).toBe(true);
  expect(result.content).toEqual([
    { type: "text", text: "Request to GET /health timed out after 25ms." },
  ]);
});

it("requires path parameters", async () => {
  await expect(
    callOperation(
      { apiUrl: "https://api.example.com", token: "t", fetch: async () => new Response() },
      tool("provisionless_delete_content_entry"),
      { slug: "post" },
    ),
  ).rejects.toThrow('Missing required argument "id".');
});

it("does not send a body for bodyless operations", async () => {
  const calls: Array<RequestInit | undefined> = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    calls.push(init);
    return new Response('{"status":"ok"}', { status: 200 });
  };

  await callOperation(
    { apiUrl: "https://api.example.com", token: "t", fetch: fetchImpl },
    tool("provisionless_get_health"),
    {},
  );

  expect(calls[0]?.body).toBeUndefined();
  expect(calls[0]?.headers).not.toHaveProperty("content-type");
});

it("returns null for an empty successful response", async () => {
  const result = await callOperation(
    {
      apiUrl: "https://api.example.com",
      token: "t",
      fetch: async () => new Response(null, { status: 204 }),
    },
    tool("provisionless_delete_content_entry"),
    { slug: "post", id: "1" },
  );

  expect(result.content).toEqual([{ type: "text", text: "null" }]);
});
