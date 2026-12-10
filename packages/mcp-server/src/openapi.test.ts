import { expect, it } from "vitest";

import {
  EXCLUDED_OPERATION_IDS,
  generateTools,
  loadOpenApi,
  type OpenApiDocument,
} from "./openapi.ts";

function document(): OpenApiDocument {
  return {
    paths: {
      "/health": {
        get: { operationId: "getHealth", summary: "Liveness check" },
      },
      "/auth/login": {
        post: { operationId: "login", summary: "Sign in and set the session cookie" },
      },
      "/auth/reset/confirm": {
        post: { operationId: "confirmPasswordReset", summary: "Set a new password" },
      },
      "/content-types": {
        get: { operationId: "listContentTypes", summary: "List content schemas" },
        post: { operationId: "putContentType", summary: "Create or replace a content schema" },
      },
      "/content/{slug}": {
        get: {
          operationId: "listContentEntries",
          summary: "List entries for a content type",
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              description: "Content type slug",
              schema: { type: "string" },
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer" },
            },
          ],
        },
        delete: {
          operationId: "deleteContentType",
          summary: "Delete a content schema and its entries",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        },
        post: {
          operationId: "createContentEntry",
          summary: "Create a content entry",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    values: {
                      type: "object",
                      additionalProperties: {},
                      description: "Field values keyed by field name",
                    },
                  },
                  required: ["values"],
                },
              },
            },
          },
        },
      },
    },
  };
}

it("generates one tool per exposed operation", () => {
  const tools = generateTools(document()).map((definition) => definition.tool.name);

  expect(tools).toEqual([
    "provisionless_get_health",
    "provisionless_list_content_types",
    "provisionless_put_content_type",
    "provisionless_list_content_entries",
    "provisionless_create_content_entry",
    "provisionless_delete_content_type",
  ]);
});

it("excludes sign-in and account-recovery operations", () => {
  const tools = generateTools(document()).map((definition) => definition.tool.name);

  expect(EXCLUDED_OPERATION_IDS.has("login")).toBe(true);
  expect(tools.some((name) => name.includes("login"))).toBe(false);
  expect(tools.some((name) => name.includes("password_reset"))).toBe(false);
});

it("builds input schemas from path, query, and body fields", () => {
  const entry = generateTools(document()).find(
    (definition) => definition.tool.name === "provisionless_create_content_entry",
  );

  expect(entry?.tool.inputSchema).toMatchObject({
    type: "object",
    properties: {
      slug: { type: "string" },
      values: { type: "object" },
    },
    required: ["slug", "values"],
    additionalProperties: false,
  });
  expect(entry?.bodyProperties).toEqual(["values"]);
});

it("marks admin operations in the description", () => {
  const contentType = generateTools(document()).find(
    (definition) => definition.tool.name === "provisionless_list_content_types",
  );

  expect(contentType?.tool.description).toContain("Requires an admin session.");
});

it("derives annotations from the HTTP method", () => {
  const byName = new Map(
    generateTools(document()).map((definition) => [definition.tool.name, definition.tool]),
  );

  expect(byName.get("provisionless_list_content_entries")?.annotations).toMatchObject({
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  expect(byName.get("provisionless_delete_content_type")?.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
  });
  expect(byName.get("provisionless_create_content_entry")?.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
  });
});

it("rejects body fields that collide with parameters", () => {
  const document: OpenApiDocument = {
    paths: {
      "/content/{slug}": {
        post: {
          operationId: "createContentEntry",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { slug: { type: "string" } },
                },
              },
            },
          },
        },
      },
    },
  };

  expect(() => generateTools(document)).toThrow(/collides with a parameter/);
});

it("rejects unsupported parameter locations", () => {
  const document: OpenApiDocument = {
    paths: {
      "/health": {
        get: {
          operationId: "getHealth",
          parameters: [{ name: "x-trace", in: "header", schema: { type: "string" } }],
        },
      },
    },
  };

  expect(() => generateTools(document)).toThrow(/unsupported header parameter/);
});

it("loads the OpenAPI document from the API", async () => {
  const requested: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    requested.push(String(input));
    return new Response(JSON.stringify(document()), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const loaded = await loadOpenApi("https://api.example.com/", fetchImpl);

  expect(requested).toEqual(["https://api.example.com/openapi.json"]);
  expect(loaded.paths?.["/health"]?.get?.operationId).toBe("getHealth");
});

it("reports an actionable error when the document cannot be loaded", async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response("not found", { status: 404, statusText: "Not Found" });

  await expect(loadOpenApi("https://api.example.com", fetchImpl)).rejects.toThrow(
    /https:\/\/api\.example\.com\/openapi\.json: HTTP 404 Not Found/,
  );
});
