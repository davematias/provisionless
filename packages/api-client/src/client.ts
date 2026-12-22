import createClient from "openapi-fetch";
import type { Client, ClientOptions } from "openapi-fetch";

import type { paths } from "./generated/openapi.ts";

/** Options for creating a Provisionless API client. */
export interface ApiClientOptions extends Omit<ClientOptions, "baseUrl"> {
  /** Base URL of the Provisionless API, for example `https://api.example.com`. */
  baseUrl: string;
  /**
   * Credentials mode sent with every request. Defaults to `"include"` so browsers send the
   * `provisionless_session` cookie on cross-origin requests.
   */
  credentials?: RequestCredentials;
}

/** A typed Provisionless API client using `openapi-fetch` and the generated OpenAPI types. */
export type ApiClient = Client<paths>;

/**
 * Creates a Provisionless API client bound to the given base URL.
 *
 * The client exposes `openapi-fetch` methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) typed against
 * the generated OpenAPI types. Responses resolve to `{ data, error, response }`.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const { baseUrl, credentials, ...rest } = options;
  let basePath = baseUrl.trim();
  while (basePath.endsWith("/")) {
    basePath = basePath.slice(0, -1);
  }
  if (!basePath) {
    throw new Error("createApiClient requires a non-empty baseUrl.");
  }
  return createClient<paths>({
    ...rest,
    baseUrl: basePath,
    credentials: credentials ?? "include",
  });
}
