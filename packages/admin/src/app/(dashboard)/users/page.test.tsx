import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import UsersPage from "./page.tsx";

const API = "https://api.example.test";

interface TestUser {
  username: string;
  id: string;
  email: string;
  isAdmin: boolean;
  firstName: string;
  lastName: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

const ada: TestUser = {
  username: "ada",
  id: "1",
  email: "ada@example.com",
  isAdmin: true,
  firstName: "Ada",
  lastName: "Lovelace",
  enabled: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const grace: TestUser = {
  username: "grace",
  id: "2",
  email: "grace@example.com",
  isAdmin: false,
  firstName: "Grace",
  lastName: "Hopper",
  enabled: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = API;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => handler(String(input), init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function stubAdminFetch(
  users: TestUser[],
  handler?: (url: string, init?: RequestInit) => Promise<Response>,
  currentUser: TestUser = ada,
) {
  return stubFetch(async (url, init) => {
    if (url.endsWith("/auth/me")) {
      return jsonResponse({ user: currentUser });
    }
    if (url.endsWith("/users") && (!init?.method || init.method === "GET")) {
      return jsonResponse({ users });
    }
    if (handler) {
      return handler(url, init);
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
}

function requestBody(init: RequestInit | undefined): unknown {
  return JSON.parse(String(init?.body));
}

it("shows a permission message to non-admin users without loading users", async () => {
  const fetchMock = stubFetch(async (url) => {
    if (url.endsWith("/auth/me")) {
      return jsonResponse({ user: { ...ada, isAdmin: false } });
    }
    return jsonResponse({ users: [ada] });
  });
  render(<UsersPage />);

  await screen.findByText("Only administrators can manage users.");
  expect(screen.queryByLabelText("Username")).toBeNull();
  expect(screen.queryByText("ada@example.com")).toBeNull();
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith("/users"))).toBe(false);
});

it("reports when the account cannot be verified", async () => {
  stubFetch(async () => jsonResponse({ error: "Unauthorized" }, 401));
  render(<UsersPage />);

  await screen.findByText("Could not verify your account. Refresh the page and try again.");
  expect(screen.queryByLabelText("Username")).toBeNull();
});

it("shows loading and empty states", async () => {
  let resolveUsers: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    resolveUsers = resolve;
  });
  stubFetch(async (url) => {
    if (url.endsWith("/auth/me")) {
      return jsonResponse({ user: ada });
    }
    if (url.endsWith("/users")) {
      return pending;
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Loading users…");
  resolveUsers?.(jsonResponse({ users: [] }));
  await screen.findByText("No users found.");
});

it("lists users with role, status, and self-protection controls", async () => {
  stubAdminFetch([grace, ada]);
  render(<UsersPage />);

  await screen.findByText("Grace Hopper");
  expect(screen.getAllByText("Ada Lovelace").length).toBeGreaterThan(0);
  expect(screen.getByText("ada@example.com")).toBeDefined();
  expect(screen.getByText("grace@example.com")).toBeDefined();
  const table = screen.getByRole("table");
  expect(within(table).getByText("Administrator")).toBeDefined();
  expect(within(table).getByText("Member")).toBeDefined();
  expect(within(table).getAllByText("Enabled")).toHaveLength(2);

  const disableSelf = screen.getByRole("button", {
    name: "Disable ada",
  }) as HTMLButtonElement;
  expect(disableSelf.disabled).toBe(true);
  expect(disableSelf.title).toBe("You cannot disable your own account.");

  const demoteSelf = screen.getByRole("button", {
    name: "Remove admin ada",
  }) as HTMLButtonElement;
  expect(demoteSelf.disabled).toBe(true);
  expect(demoteSelf.title).toBe("You cannot remove your own admin access.");

  expect((screen.getByRole("button", { name: "Edit ada" }) as HTMLButtonElement).disabled).toBe(
    false,
  );
  expect(
    (screen.getByRole("button", { name: "Disable grace" }) as HTMLButtonElement).disabled,
  ).toBe(false);
  expect(
    (screen.getByRole("button", { name: "Make admin grace" }) as HTMLButtonElement).disabled,
  ).toBe(false);
});

it("shows a load error and lets an admin retry", async () => {
  let attempts = 0;
  const fetchMock = stubFetch(async (url) => {
    if (url.endsWith("/auth/me")) {
      return jsonResponse({ user: ada });
    }
    if (url.endsWith("/users")) {
      attempts += 1;
      if (attempts === 1) {
        return jsonResponse({ error: "Something went wrong" }, 500);
      }
      return jsonResponse({ users: [ada, grace] });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Could not load users. Please try again.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Grace Hopper");
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("creates a user and adds it to the list", async () => {
  const created: TestUser = {
    ...grace,
    username: "grace",
    email: "grace.hopper@example.com",
    isAdmin: true,
  };
  const fetchMock = stubAdminFetch([ada], async (url, init) => {
    if (url.endsWith("/users") && init?.method === "POST") {
      return jsonResponse({ user: created }, 201);
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Ada Lovelace");
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "grace" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret-pass" } });
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Grace" } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Hopper" } });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "grace.hopper@example.com" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Administrator" }));
  fireEvent.click(screen.getByRole("button", { name: "Create user" }));

  await screen.findByText("Created user grace.");
  expect(screen.getByText("Grace Hopper")).toBeDefined();
  expect((screen.getByLabelText("Username") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("");
  expect(screen.getByRole("checkbox", { name: "Administrator" }).getAttribute("aria-checked")).toBe(
    "false",
  );
  expect(screen.getByRole("checkbox", { name: "Enabled" }).getAttribute("aria-checked")).toBe(
    "true",
  );

  const post = fetchMock.mock.calls.find(
    ([input, init]) => String(input).endsWith("/users") && init?.method === "POST",
  );
  expect(post?.[0]).toBe(`${API}/users`);
  expect(post?.[1]).toMatchObject({
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
  });
  expect(requestBody(post?.[1])).toEqual({
    username: "grace",
    password: "secret-pass",
    email: "grace.hopper@example.com",
    firstName: "Grace",
    lastName: "Hopper",
    isAdmin: true,
    enabled: true,
  });
});

it("shows validation and duplicate-username errors when creating a user", async () => {
  let mode: "duplicate" | "invalid" = "duplicate";
  stubAdminFetch([ada], async (url, init) => {
    if (url.endsWith("/users") && init?.method === "POST") {
      return mode === "duplicate"
        ? jsonResponse({ error: "Username is already taken" }, 409)
        : jsonResponse({ error: "Invalid email address" }, 400);
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Ada Lovelace");
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "grace" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret-pass" } });
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Grace" } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Hopper" } });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "grace@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create user" }));

  await screen.findByText("Username is already taken.");
  expect((screen.getByLabelText("Username") as HTMLInputElement).value).toBe("grace");

  mode = "invalid";
  fireEvent.click(screen.getByRole("button", { name: "Create user" }));
  await screen.findByText("Invalid email address");
});

it("edits a user's name and email from the edit dialog", async () => {
  const updated: TestUser = {
    ...grace,
    firstName: "Grace",
    lastName: "Murray",
    email: "grace.murray@example.com",
  };
  const fetchMock = stubAdminFetch([ada, grace], async (url, init) => {
    if (url.endsWith("/users/grace") && init?.method === "PATCH") {
      return jsonResponse({ user: updated });
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Grace Hopper");
  fireEvent.click(screen.getByRole("button", { name: "Edit grace" }));
  const dialog = await screen.findByRole("dialog", { name: "Edit user" });
  fireEvent.change(within(dialog).getByLabelText("Last name"), {
    target: { value: "Murray" },
  });
  fireEvent.change(within(dialog).getByLabelText("Email"), {
    target: { value: "grace.murray@example.com" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

  await screen.findByText("Updated grace.");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText("Grace Murray")).toBeDefined();
  expect(screen.getByText("grace.murray@example.com")).toBeDefined();

  const patch = fetchMock.mock.calls.find(
    ([input, init]) => String(input).endsWith("/users/grace") && init?.method === "PATCH",
  );
  expect(patch?.[1]).toMatchObject({
    method: "PATCH",
    credentials: "include",
    headers: { "content-type": "application/json" },
  });
  expect(requestBody(patch?.[1])).toEqual({
    firstName: "Grace",
    lastName: "Murray",
    email: "grace.murray@example.com",
  });
});

it("keeps the edit dialog open and reports update failures", async () => {
  stubAdminFetch([ada, grace], async (url, init) => {
    if (url.endsWith("/users/grace") && init?.method === "PATCH") {
      return jsonResponse({ error: "Invalid email address" }, 400);
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Grace Hopper");
  fireEvent.click(screen.getByRole("button", { name: "Edit grace" }));
  const dialog = await screen.findByRole("dialog", { name: "Edit user" });
  fireEvent.change(within(dialog).getByLabelText("Email"), {
    target: { value: "bad@example" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

  await within(dialog).findByText("Invalid email address");
  expect(screen.getByRole("dialog", { name: "Edit user" })).toBeDefined();
  expect(screen.getByText("Grace Hopper")).toBeDefined();
});

it("toggles enabled and admin access with success feedback", async () => {
  const fetchMock = stubAdminFetch([ada, grace], async (url, init) => {
    if (!url.endsWith("/users/grace") || init?.method !== "PATCH") {
      throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
    }
    const changes = requestBody(init) as Partial<TestUser>;
    const user = { ...grace, ...changes };
    return jsonResponse({ user });
  });
  render(<UsersPage />);

  await screen.findByText("Grace Hopper");
  fireEvent.click(screen.getByRole("button", { name: "Disable grace" }));
  await screen.findByText("Disabled grace.");
  expect(screen.getAllByText("Disabled")).toHaveLength(1);
  expect(requestBody(fetchMock.mock.calls.at(-1)?.[1])).toEqual({ enabled: false });

  fireEvent.click(screen.getByRole("button", { name: "Enable grace" }));
  await screen.findByText("Enabled grace.");
  expect(requestBody(fetchMock.mock.calls.at(-1)?.[1])).toEqual({ enabled: true });

  fireEvent.click(screen.getByRole("button", { name: "Make admin grace" }));
  await screen.findByText("Granted admin access to grace.");
  expect(requestBody(fetchMock.mock.calls.at(-1)?.[1])).toEqual({ isAdmin: true });
  expect(screen.getByRole("button", { name: "Remove admin grace" })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Remove admin grace" }));
  await screen.findByText("Removed admin access from grace.");
  expect(requestBody(fetchMock.mock.calls.at(-1)?.[1])).toEqual({ isAdmin: false });
  expect(screen.getByRole("button", { name: "Make admin grace" })).toBeDefined();
});

it("shows failure feedback and keeps the row state when a toggle fails", async () => {
  stubAdminFetch([ada, grace], async (url, init) => {
    if (url.endsWith("/users/grace") && init?.method === "PATCH") {
      return jsonResponse({ error: "Request failed" }, 500);
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  render(<UsersPage />);

  await screen.findByText("Grace Hopper");
  fireEvent.click(screen.getByRole("button", { name: "Disable grace" }));

  await screen.findByText("Could not update the user. Please try again.");
  expect(within(screen.getByRole("table")).getAllByText("Enabled")).toHaveLength(2);
  expect(
    (screen.getByRole("button", { name: "Disable grace" }) as HTMLButtonElement).disabled,
  ).toBe(false);
});
