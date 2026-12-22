import { serve } from "@hono/node-server";
import { createApp } from "@provisionless/api";
import {
  hashPassword,
  type ContentEntry,
  type ContentType,
  type ContentTypeInput,
  type User,
} from "@provisionless/core";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";

import { createApiClient, type ApiClient } from "./index.ts";

const PASSWORD = "correct horse battery staple";
const JWT_SECRET = "api-client-integration-secret";

function user(overrides: Partial<User> & Pick<User, "id" | "username" | "isAdmin">): User {
  return {
    email: `${overrides.username}@example.com`,
    firstName: "Test",
    lastName: "User",
    enabled: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    passwordChangedAt: "2026-01-01T00:00:00.000Z",
    passwordHash: "",
    ...overrides,
  };
}

function createMemoryContentTypeStore() {
  const types = new Map<string, ContentType>();
  return {
    get: (slug: string) => Promise.resolve(types.get(slug)),
    list: () => Promise.resolve([...types.values()]),
    put: (input: ContentTypeInput) => {
      const now = new Date().toISOString();
      const existing = types.get(input.slug);
      const contentType: ContentType = {
        ...input,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      types.set(input.slug, contentType);
      return Promise.resolve(contentType);
    },
    delete: (slug: string) => Promise.resolve(types.delete(slug)),
  };
}

function createMemoryContentEntryStore() {
  const entries = new Map<string, ContentEntry>();
  return {
    get: (type: string, id: string) => Promise.resolve(entries.get(`${type}:${id}`)),
    list: (type: string) =>
      Promise.resolve([...entries.values()].filter((entry) => entry.type === type)),
    create: (contentType: ContentType, values: unknown) => {
      const now = new Date().toISOString();
      const entry: ContentEntry = {
        type: contentType.slug,
        id: crypto.randomUUID(),
        values: values as ContentEntry["values"],
        createdAt: now,
        updatedAt: now,
      };
      entries.set(`${entry.type}:${entry.id}`, entry);
      return Promise.resolve(entry);
    },
    update: (contentType: ContentType, id: string, values: unknown) => {
      const key = `${contentType.slug}:${id}`;
      const existing = entries.get(key);
      if (!existing) {
        throw new Error(`Unknown entry ${key}`);
      }
      const updated: ContentEntry = {
        ...existing,
        values: values as ContentEntry["values"],
        updatedAt: new Date().toISOString(),
      };
      entries.set(key, updated);
      return Promise.resolve(updated);
    },
    delete: (type: string, id: string) => Promise.resolve(entries.delete(`${type}:${id}`)),
    deleteByType: (type: string) => {
      let deleted = 0;
      for (const [key, entry] of entries) {
        if (entry.type === type) {
          entries.delete(key);
          deleted += 1;
        }
      }
      return Promise.resolve(deleted);
    },
  };
}

let apiServer: ReturnType<typeof serve>;
let baseUrl: string;
let client: ApiClient;
let sessionCookie = "";

const fetchApi = async (request: Request): Promise<Response> => {
  const headers = new Headers(request.headers);
  if (sessionCookie) {
    headers.set("cookie", sessionCookie);
  }
  const response = await fetch(request, { headers });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) {
    const pair = setCookie.split(";", 1)[0] ?? "";
    if (pair.startsWith("provisionless_session=")) {
      sessionCookie = pair === "provisionless_session=" ? "" : pair;
    }
  }
  return response;
};

beforeAll(async () => {
  const admin = user({
    id: "admin-id",
    username: "admin",
    isAdmin: true,
    passwordHash: await hashPassword(PASSWORD),
  });
  const users = [admin];
  const app = createApp({
    users: {
      getUser: async (username) => users.find((entry) => entry.username === username),
      listUsers: async () => users,
      createUser: async () => {
        throw new Error("not used");
      },
      updateUser: async () => {
        throw new Error("not used");
      },
    },
    resetTokens: {
      create: async () => "reset-token",
      consume: async () => undefined,
    },
    contentTypes: createMemoryContentTypeStore(),
    contentEntries: createMemoryContentEntryStore(),
    jwtSecret: JWT_SECRET,
    secureCookies: false,
    cookieSameSite: "Lax",
    adminBaseUrl: "http://localhost",
  });

  apiServer = serve({ fetch: app.fetch, port: 0 });
  await once(apiServer, "listening");
  const address = apiServer.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
  client = createApiClient({ baseUrl, fetch: fetchApi });
});

afterAll(async () => {
  await new Promise<void>((resolveClose, rejectClose) => {
    apiServer.close((error) => (error ? rejectClose(error) : resolveClose()));
  });
});

it("calls the public health endpoint through the typed client", async () => {
  const result = await client.GET("/health");
  expect(result.error).toBeUndefined();
  expect(result.data).toEqual({ status: "ok" });
});

it("returns the API error for unauthenticated calls", async () => {
  const result = await client.GET("/auth/me");
  expect(result.data).toBeUndefined();
  expect(result.response.status).toBe(401);
  expect(result.error).toEqual({ error: "Unauthorized" });
});

it("signs in and runs a content type and entry workflow with the session cookie", async () => {
  const loggedIn = await client.POST("/auth/login", {
    body: { username: "admin", password: PASSWORD },
  });
  expect(loggedIn.error).toBeUndefined();
  expect(loggedIn.data?.user.username).toBe("admin");
  expect(sessionCookie).toMatch(/^provisionless_session=.+/);

  const me = await client.GET("/auth/me");
  expect(me.data?.user).toMatchObject({ username: "admin", isAdmin: true });

  const savedType = await client.PUT("/content-types/{slug}", {
    params: { path: { slug: "article" } },
    body: {
      name: "Article",
      fields: [
        { name: "title", type: "string", required: true },
        { name: "published", type: "boolean" },
      ],
    },
  });
  expect(savedType.error).toBeUndefined();
  expect(savedType.data?.contentType).toMatchObject({ slug: "article", name: "Article" });

  const fetchedType = await client.GET("/content-types/{slug}", {
    params: { path: { slug: "article" } },
  });
  expect(fetchedType.data?.contentType.fields).toEqual([
    { name: "title", type: "string", required: true },
    { name: "published", type: "boolean" },
  ]);
  const listedTypes = await client.GET("/content-types");
  expect(listedTypes.data?.contentTypes.map((entry) => entry.slug)).toEqual(["article"]);

  const created = await client.POST("/content/{slug}", {
    params: { path: { slug: "article" } },
    body: { values: { title: "Hello", published: true } },
  });
  expect(created.error).toBeUndefined();
  expect(created.data?.entry).toMatchObject({
    type: "article",
    values: { title: "Hello", published: true },
  });
  const entryId = created.data?.entry.id;
  if (!entryId) {
    throw new Error("Expected the created entry to have an id.");
  }

  const fetchedEntry = await client.GET("/content/{slug}/{id}", {
    params: { path: { slug: "article", id: entryId } },
  });
  expect(fetchedEntry.data?.entry.id).toBe(entryId);

  const updated = await client.PUT("/content/{slug}/{id}", {
    params: { path: { slug: "article", id: entryId } },
    body: { values: { title: "Updated", published: false } },
  });
  expect(updated.data?.entry.values).toEqual({ title: "Updated", published: false });

  const listedEntries = await client.GET("/content/{slug}", {
    params: { path: { slug: "article" } },
  });
  expect(listedEntries.data?.entries).toHaveLength(1);
  expect(listedEntries.data?.entries[0]).toMatchObject({
    id: entryId,
    values: { title: "Updated", published: false },
  });

  const deletedEntry = await client.DELETE("/content/{slug}/{id}", {
    params: { path: { slug: "article", id: entryId } },
  });
  expect(deletedEntry.error).toBeUndefined();
  expect(deletedEntry.data).toEqual({ ok: true });

  const missingEntry = await client.GET("/content/{slug}/{id}", {
    params: { path: { slug: "article", id: entryId } },
  });
  expect(missingEntry.data).toBeUndefined();
  expect(missingEntry.response.status).toBe(404);
  expect(missingEntry.error).toEqual({ error: "Content entry not found" });

  const deletedType = await client.DELETE("/content-types/{slug}", {
    params: { path: { slug: "article" } },
  });
  expect(deletedType.data).toEqual({ ok: true });
  const listedAfterDelete = await client.GET("/content-types");
  expect(listedAfterDelete.data?.contentTypes).toEqual([]);
});

it("signs out and stops authenticating with the cleared session cookie", async () => {
  const loggedOut = await client.POST("/auth/logout");
  expect(loggedOut.error).toBeUndefined();
  expect(loggedOut.data).toEqual({ ok: true });

  const result = await client.GET("/auth/me");
  expect(result.data).toBeUndefined();
  expect(result.response.status).toBe(401);
});
