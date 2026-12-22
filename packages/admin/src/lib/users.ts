function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "";
}

/** Public user returned by the Provisionless user management API. */
export interface User {
  username: string;
  id: string;
  email: string;
  isAdmin: boolean;
  firstName: string;
  lastName: string;
  pictureUrl?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Fields accepted when creating a user. */
export interface CreateUserInput {
  username: string;
  password: string;
  email: string;
  firstName: string;
  lastName: string;
  isAdmin: boolean;
  enabled: boolean;
}

/** Fields accepted when updating a user. */
export type UpdateUserInput = Partial<
  Pick<User, "firstName" | "lastName" | "email" | "isAdmin" | "enabled">
>;

/** Error thrown when a user management API request fails. */
export class UsersApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "UsersApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === "string" ? body.error : "Request failed";
    throw new UsersApiError(message, response.status);
  }

  return body as T;
}

/** Lists every user, ordered by username. */
export async function listUsers(): Promise<User[]> {
  const body = await request<{ users: User[] }>("/users");
  return body.users;
}

/** Creates a user with the supplied profile, password, and flags. */
export async function createUser(input: CreateUserInput): Promise<User> {
  const body = await request<{ user: User }>("/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.user;
}

/** Applies the supplied changes to an existing user. */
export async function updateUser(username: string, changes: UpdateUserInput): Promise<User> {
  const body = await request<{ user: User }>(`/users/${encodeURIComponent(username)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
  return body.user;
}

/** Maps a caught user API error to a user-facing message, falling back for unknown errors. */
export function usersErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof UsersApiError) {
    if (error.status >= 500) {
      return fallback;
    }
    if (error.status === 401) {
      return "Your session has expired. Refresh the page and sign in again.";
    }
    if (error.status === 403) {
      return "Only administrators can manage users.";
    }
    if (error.status === 404) {
      return "User not found.";
    }
    if (error.status === 409) {
      return "Username is already taken.";
    }
    return error.message !== "" && error.message !== "Request failed" ? error.message : fallback;
  }
  return fallback;
}
