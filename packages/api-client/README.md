# @provisionless/api-client

A TypeScript client for the Provisionless API, generated from the repository's committed
`openapi.json` with the OpenAPI Generator `typescript-fetch` target. It gives API consumers typed
operations and models plus session-cookie authentication for browser and Node.js use.

## Requirements

- Node.js 22 or newer when used in Node (the package uses the global `fetch`).

## Install

```bash
npm install @provisionless/api-client
```

### Build from source

From the repository root:

```bash
npm install
npm run build --workspace=@provisionless/api-client
```

## Usage

Create a client bound to the API base URL:

```ts
import { createApiClient } from "@provisionless/api-client";

const client = createApiClient({ baseUrl: "https://api.example.com" });
```

`createApiClient` defaults to `credentials: "include"` so browsers send the `provisionless_session`
cookie, which the API sets as an `httpOnly` cookie. Sign in, then call the generated operations:

```ts
const { user } = await client.auth.login({
  loginRequest: { username: "you@example.com", password: "your-password" },
});

const me = await client.auth.getCurrentUser();
const { entries } = await client.content.listContentEntries({ slug: "post" });
```

Each generated API class is exposed on the client: `auth`, `content`, `contentTypes`, `health`, and
`users`. The client also exposes its generated `configuration`. The generated classes and models are
re-exported too, so advanced consumers can construct a subset of the API directly:

```ts
import { Configuration, HealthApi } from "@provisionless/api-client";

const health = new HealthApi(new Configuration({ basePath: "https://api.example.com" }));
await health.getHealth();
```

### Options

| Option        | Default   | Description                                                                               |
| ------------- | --------- | ----------------------------------------------------------------------------------------- |
| `baseUrl`     | Required  | Base URL of the API, for example `https://api.example.com`. Trailing slashes are removed. |
| `credentials` | `include` | Fetch credentials mode. Use `include` for cross-origin browser requests with the cookie.  |
| `fetchApi`    | `fetch`   | Custom fetch implementation.                                                              |
| `headers`     | None      | Headers sent with every request.                                                          |
| `middleware`  | None      | Generated client middleware hooks.                                                        |

### Node.js sessions

Node's `fetch` does not keep a cookie jar. After signing in, either pass the cookie on every
request:

```ts
const client = createApiClient({
  baseUrl: "https://api.example.com",
  headers: { cookie: `provisionless_session=${process.env.PROVISIONLESS_SESSION_TOKEN}` },
});
```

or supply a `fetchApi` wrapper that captures `set-cookie` from the login response and adds a
`cookie` header to later requests. Treat the session cookie as a password.

### Errors

Non-2xx responses throw a generated `ResponseError`. Its `response` is the raw `Response`, so the
status and API error body are available:

```ts
import { ResponseError } from "@provisionless/api-client";

try {
  await client.auth.login({ loginRequest: { username, password } });
} catch (error) {
  if (error instanceof ResponseError) {
    console.error(error.response.status, await error.response.json());
  }
  throw error;
}
```

## Development

The generated code lives in `src/generated/` and is a gitignored build artifact, not committed. The
build regenerates it from the repository's `openapi.json` before compiling, so the released package
always matches the current API spec. Do not edit generated files by hand. `src/client.ts` adds the
small `createApiClient` wrapper, and `src/index.ts` exports both.

### Generator prerequisites

- The pinned OpenAPI Generator CLI (`@openapitools/openapi-generator-cli`) is a workspace
  devDependency. It downloads the pinned OpenAPI Generator JAR (`openapitools.json`) on first use.
- A **Java 11+ runtime** is required to run the generator. Install a JDK and make `java` available
  on `PATH`, or set `JAVA_HOME`. With Homebrew on macOS:

  ```bash
  brew install openjdk
  export JAVA_HOME=/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home
  export PATH="$JAVA_HOME/bin:$PATH"
  ```

### Generate

From the repository root, to produce the client without building:

```bash
npm run api-client:generate
```

Or from the package: `npm run generate --workspace=@provisionless/api-client`. The package build
(`npm run build --workspace=@provisionless/api-client`) runs this generator automatically. The
generator configuration is in `openapi-generator-config.json`; the generator version is pinned in
`openapitools.json`.

### Tests

```bash
npm run build --workspace=@provisionless/api-client # also generates the client
npm test --workspace=@provisionless/api-client                 # unit tests
npm run test:integration --workspace=@provisionless/api-client # real API workflow
npm run typecheck --workspace=@provisionless/api-client
npm run lint --workspace=@provisionless/api-client
```

From the repository root, Turborepo builds the package before running its typecheck, unit tests,
and integration tests. Unit tests mock `fetch` and cover base URL, credentials, headers, request
bodies, response parsing, and API errors. The integration test starts the real API in-process with
in-memory stores and drives sign-in, the session cookie, content type and entry operations, and
sign-out through the generated client.

### Package verification

```bash
npm run build --workspace=@provisionless/api-client
node packages/api-client/scripts/verify-package.mjs --tag api-client-vX.Y.Z
```

The package version must match the tag. The script checks the package metadata and the `npm pack`
contents: only `dist/`, `package.json`, `README.md`, `LICENSE`, and an optional release `CHANGELOG.md`
are allowed.

## Releasing

`@provisionless/api-client` is released through release-please with component `api-client`, which
creates tags in the `api-client-vX.Y.Z` format, and published by
`.github/workflows/release-api-client.yml` when an `api-client-v*` GitHub release is published or a
tag is dispatched manually. The workflow installs Java, generates the client through the package
build, verifies the tag, package metadata, tarball contents, and that the version is not already on
npm, then publishes with provenance and public access. The package starts at `0.0.0` until
release-please proposes its first version. Full operational details live in
[`docs/releases.md`](../../docs/releases.md).

### First publish and trusted publishing

Trusted publishing cannot be configured before the package exists, so publish the first version
with an npm token or a manual `npm publish` from the matching release tag. With a granular
`NPM_TOKEN` stored as a repository secret:

```bash
gh secret set NPM_TOKEN --repo davematias/provisionless
gh workflow run release-api-client.yml --ref main -f tag=api-client-v0.1.0
```

Or manually, from the tag:

```bash
git fetch --tags
git checkout api-client-v0.1.0
npm ci
npm run build --workspace=@provisionless/api-client
npm publish --workspace=@provisionless/api-client --access public
```

Verify `npm view @provisionless/api-client version`, then configure a trusted publisher at npmjs.com
→ `@provisionless/api-client` → Settings → Trusted publishing → GitHub Actions with user
`davematias`, repository `provisionless`, workflow `release-api-client.yml`, and the `npm publish`
action allowed. Delete any bootstrap token afterwards.

### Retrying a publish

Dispatch the workflow with the release tag; it builds from the ref it runs on, so pass `--ref main`
to retry or bootstrap an existing tag whose version still matches `packages/api-client/package.json`:

```bash
gh workflow run release-api-client.yml --ref main -f tag=api-client-vX.Y.Z
```
