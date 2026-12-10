import { serve } from "@hono/node-server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { createApp } from "@provisionless/api";
import { hashPassword, type User } from "@provisionless/core";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

const PASSWORD = "correct horse battery staple";
const JWT_SECRET = "mcp-integration-secret";
const PACKAGE_ROOT = resolve(import.meta.dirname, "..");

let apiServer: ReturnType<typeof serve>;
let client: Client;
let baseUrl: string;
let adminToken: string;
let memberToken: string;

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

async function seedUser(overrides: Partial<User> & Pick<User, "id" | "username" | "isAdmin">) {
  return user({ ...overrides, passwordHash: await hashPassword(PASSWORD) });
}

async function login(username: string): Promise<string> {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password: PASSWORD }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie") ?? "";
  const match = /(?:^|,\s*)provisionless_session=([^;]+)/.exec(cookie);
  if (!match?.[1]) {
    throw new Error(`Login did not set a session cookie: ${cookie}`);
  }
  return match[1];
}

function textOf(result: Awaited<ReturnType<Client["callTool"]>>): string {
  return result.content
    .filter((block): block is { type: "text"; text: string } => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

beforeAll(async () => {
  const admin = await seedUser({ id: "admin-id", username: "admin", isAdmin: true });
  const member = await seedUser({ id: "member-id", username: "member", isAdmin: false });
  const users = [admin, member];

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
    contentTypes: {
      get: async () => undefined,
      list: async () => [],
      put: async () => {
        throw new Error("not used");
      },
      delete: async () => false,
    },
    contentEntries: {
      get: async () => undefined,
      list: async () => [],
      create: async () => {
        throw new Error("not used");
      },
      update: async () => {
        throw new Error("not used");
      },
      delete: async () => false,
      deleteByType: async () => 0,
    },
    jwtSecret: JWT_SECRET,
    secureCookies: false,
    cookieSameSite: "Lax",
    adminBaseUrl: "http://localhost",
  });

  apiServer = serve({ fetch: app.fetch, port: 0 });
  await once(apiServer, "listening");
  const address = apiServer.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
  adminToken = await login("admin");
  memberToken = await login("member");

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--experimental-strip-types", "src/index.ts"],
    cwd: PACKAGE_ROOT,
    env: {
      ...getDefaultEnvironment(),
      PROVISIONLESS_API_URL: baseUrl,
      PROVISIONLESS_SESSION_TOKEN: memberToken,
    },
  });
  client = new Client({ name: "integration-client", version: "0.0.0" }, { capabilities: {} });
  await client.connect(transport);
});

afterAll(async () => {
  await client.close();
  await new Promise<void>((resolveClose, rejectClose) => {
    apiServer.close((error) => (error ? rejectClose(error) : resolveClose()));
  });
});

it("lists the 14 exposed tools over stdio", async () => {
  const list = await client.listTools();
  const names = list.tools.map((tool) => tool.name);

  expect(names).toHaveLength(14);
  expect(names).toContain("provisionless_get_health");
  expect(names).toContain("provisionless_get_current_user");
  expect(names).toContain("provisionless_list_content_entries");
  expect(names).toContain("provisionless_list_users");
  expect(names).not.toContain("provisionless_login");
  expect(names).not.toContain("provisionless_confirm_password_reset");
});

it("calls the public health tool", async () => {
  const result = await client.callTool({
    name: "provisionless_get_health",
    arguments: {},
  });

  expect(result.isError).toBeUndefined();
  expect(textOf(result)).toBe('{"status":"ok"}');
});

it("calls an authenticated tool with the session cookie", async () => {
  const result = await client.callTool({
    name: "provisionless_get_current_user",
    arguments: {},
  });

  expect(result.isError).toBeUndefined();
  expect(JSON.parse(textOf(result))).toMatchObject({ user: { username: "member" } });
});

it("returns an API authorization error for an admin-only tool", async () => {
  const result = await client.callTool({
    name: "provisionless_list_users",
    arguments: {},
  });

  expect(result.isError).toBe(true);
  expect(textOf(result)).toContain("HTTP 403");
});

it("keeps the admin session usable for admin-only tools", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--experimental-strip-types", "src/index.ts"],
    cwd: PACKAGE_ROOT,
    env: {
      ...getDefaultEnvironment(),
      PROVISIONLESS_API_URL: baseUrl,
      PROVISIONLESS_SESSION_TOKEN: adminToken,
    },
  });
  const adminClient = new Client(
    { name: "admin-integration-client", version: "0.0.0" },
    { capabilities: {} },
  );
  await adminClient.connect(transport);

  try {
    const result = await adminClient.callTool({
      name: "provisionless_list_users",
      arguments: {},
    });
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(textOf(result))).toMatchObject({
      users: [{ username: "admin" }, { username: "member" }],
    });
  } finally {
    await adminClient.close();
  }
});
