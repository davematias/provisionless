/** Runtime configuration read from the MCP host's environment. */
export interface Config {
  apiUrl: string;
  token: string;
  timeoutMs: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Reads the API URL and session token. Both are required: without a token every authenticated
 * tool would fail, and a missing URL cannot be recovered from.
 */
export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const apiUrl = env.PROVISIONLESS_API_URL?.trim();
  if (!apiUrl) {
    throw new Error("PROVISIONLESS_API_URL is required (for example, https://api.example.com).");
  }
  const token = env.PROVISIONLESS_SESSION_TOKEN?.trim();
  if (!token) {
    throw new Error(
      "PROVISIONLESS_SESSION_TOKEN is required; use the value of the provisionless_session cookie.",
    );
  }

  const rawTimeout = env.PROVISIONLESS_TIMEOUT_MS?.trim();
  const timeoutMs = rawTimeout ? Number(rawTimeout) : DEFAULT_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("PROVISIONLESS_TIMEOUT_MS must be a positive number of milliseconds.");
  }

  return { apiUrl: apiUrl.replace(/\/+$/, ""), token, timeoutMs };
}
