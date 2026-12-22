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

import { ResponseError, createApiClient, type ApiClient, type FetchAPI } from "./index.ts";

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

const fetchApi: FetchAPI = async (input, init) => {
  const headers = new Headers(init?.headers);
  if (sessionCookie) {
    headers.set("cookie", sessionCookie);
  }
  const response = await fetch(input, { ...init, headers });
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
  client = createApiClient({ baseUrl, fetchApi });
});

afterAll(async () => {
  await new Promise<void>((resolveClose, rejectClose) => {
    apiServer.close((error) => (error ? rejectClose(error) : resolveClose()));
  });
});

it("calls the public health endpoint through the generated client", async () => {
  await expect(client.health.getHealth()).resolves.toEqual({ status: "ok" });
});

it("rejects unauthenticated calls with a ResponseError", async () => {
  const error = await client.auth.getCurrentUser().catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ResponseError);
  expect((error as ResponseError).response.status).toBe(401);
});

it("signs in and runs a content type and entry workflow with the session cookie", async () => {
  const loggedIn = await client.auth.login({
    loginRequest: { username: "admin", password: PASSWORD },
  });
  expect(loggedIn.user.username).toBe("admin");
  expect(sessionCookie).toMatch(/^provisionless_session=.+/);

  const me = await client.auth.getCurrentUser();
  expect(me.user).toMatchObject({ username: "admin", isAdmin: true });

  const savedType = await client.contentTypes.putContentType({
    slug: "article",
    putContentTypeRequest: {
      name: "Article",
      fields: [
        { name: "title", type: "string", required: true },
        { name: "published", type: "boolean" },
      ],
    },
  });
  expect(savedType.contentType).toMatchObject({ slug: "article", name: "Article" });

  const fetchedType = await client.contentTypes.getContentType({ slug: "article" });
  expect(fetchedType.contentType.fields).toEqual([
    { name: "title", type: "string", required: true },
    { name: "published", type: "boolean" },
  ]);
  const listedTypes = await client.contentTypes.listContentTypes();
  expect(listedTypes.contentTypes.map((entry) => entry.slug)).toEqual(["article"]);

  const created = await client.content.createContentEntry({
    slug: "article",
    createContentEntryRequest: { values: { title: "Hello", published: true } },
  });
  expect(created.entry).toMatchObject({
    type: "article",
    values: { title: "Hello", published: true },
  });
  const entryId = created.entry.id;

  const fetchedEntry = await client.content.getContentEntry({ slug: "article", id: entryId });
  expect(fetchedEntry.entry.id).toBe(entryId);

  const updated = await client.content.updateContentEntry({
    slug: "article",
    id: entryId,
    createContentEntryRequest: { values: { title: "Updated", published: false } },
  });
  expect(updated.entry.values).toEqual({ title: "Updated", published: false });

  const listedEntries = await client.content.listContentEntries({ slug: "article" });
  expect(listedEntries.entries).toHaveLength(1);
  expect(listedEntries.entries[0]).toMatchObject({
    id: entryId,
    values: { title: "Updated", published: false },
  });

  await expect(
    client.content.deleteContentEntry({ slug: "article", id: entryId }),
  ).resolves.toEqual({ ok: true });
  const missingEntry = await client.content
    .getContentEntry({ slug: "article", id: entryId })
    .catch((caught: unknown) => caught);
  expect(missingEntry).toBeInstanceOf(ResponseError);
  expect((missingEntry as ResponseError).response.status).toBe(404);

  await expect(client.contentTypes.deleteContentType({ slug: "article" })).resolves.toEqual({
    ok: true,
  });
  const listedAfterDelete = await client.contentTypes.listContentTypes();
  expect(listedAfterDelete.contentTypes).toEqual([]);
});

it("signs out and stops authenticating with the cleared session cookie", async () => {
  await expect(client.auth.logout()).resolves.toEqual({ ok: true });
  const error = await client.auth.getCurrentUser().catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ResponseError);
  expect((error as ResponseError).response.status).toBe(401);
});
