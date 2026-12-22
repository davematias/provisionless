import {
  AuthApi,
  Configuration,
  ContentApi,
  ContentTypesApi,
  HealthApi,
  UsersApi,
  type ConfigurationParameters,
  type FetchAPI,
} from "./generated/index.js";

/** Options for creating a Provisionless API client. */
export interface ApiClientOptions {
  /** Base URL of the Provisionless API, for example `https://api.example.com`. */
  baseUrl: string;
  /**
   * Credentials mode sent with every request. Defaults to `"include"` so browsers send the
   * `provisionless_session` cookie on cross-origin requests.
   */
  credentials?: RequestCredentials;
  /** Custom fetch implementation. Defaults to the global `fetch`. */
  fetchApi?: FetchAPI;
  /**
   * Headers sent with every request. In Node, where fetch does not manage cookies, pass the
   * session cookie here (for example `{ cookie: "provisionless_session=..." }`).
   */
  headers?: ConfigurationParameters["headers"];
  /** Middleware applied to every request. */
  middleware?: ConfigurationParameters["middleware"];
}

/** A configured client with one generated API instance per API tag. */
export interface ApiClient {
  /** The underlying generated configuration. */
  configuration: Configuration;
  /** Authentication operations: login, logout, password reset, and the current user. */
  auth: AuthApi;
  /** Content entry operations. */
  content: ContentApi;
  /** Content type operations. */
  contentTypes: ContentTypesApi;
  /** Health check. */
  health: HealthApi;
  /** User management operations. */
  users: UsersApi;
}

/**
 * Creates a Provisionless API client bound to the given base URL.
 *
 * The generated API classes are re-exported from this package, so consumers can also build their
 * own generated instances from a `Configuration` when they need a subset of the API.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const baseUrl = options.baseUrl.trim();
  if (!baseUrl) {
    throw new Error("createApiClient requires a non-empty baseUrl.");
  }
  let basePath = baseUrl;
  while (basePath.endsWith("/")) {
    basePath = basePath.slice(0, -1);
  }
  if (!basePath) {
    throw new Error("createApiClient requires a non-empty baseUrl.");
  }
  const configuration = new Configuration({
    basePath,
    credentials: options.credentials ?? "include",
    fetchApi: options.fetchApi,
    headers: options.headers,
    middleware: options.middleware,
  });
  return {
    configuration,
    auth: new AuthApi(configuration),
    content: new ContentApi(configuration),
    contentTypes: new ContentTypesApi(configuration),
    health: new HealthApi(configuration),
    users: new UsersApi(configuration),
  };
}
