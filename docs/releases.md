# Releases

Releases are automated with [release-please](https://github.com/googleapis/release-please). Merging
conventional commits to `main` opens or updates a release pull request with version bumps and
changelog entries. Merging that pull request creates the matching tags and GitHub releases.

## Packages

The manifest covers four packages:

| Path                  | Package                     | Tag                             |
| --------------------- | --------------------------- | ------------------------------- |
| `.`                   | `provisionless-monorepo`    | `provisionless-monorepo-vX.Y.Z` |
| `packages/cli`        | `@provisionless/cli`        | `provisionless-vX.Y.Z`          |
| `packages/mcp-server` | `@provisionless/mcp-server` | `mcp-server-vX.Y.Z`             |
| `packages/api-client` | `@provisionless/api-client` | `api-client-vX.Y.Z`             |

The root release and CLI release form a linked release train using the `linked-versions` plugin:
whenever either component gets a release, release-please sets both to the same version. The root
package tracks changes to `packages/admin`, `packages/api`, `packages/core`,
`packages/design-system`, `packages/cli`, and root toolchain files, because those all ship in the
CLI deploy artifacts. Commits that only touch `docs`, `packages/website`, `packages/mcp-server`,
`packages/api-client`, `packages/tooling`, `brand`, or `.github` are excluded from the root package
so they do not trigger a CLI release.

The CLI release is the one that npm publishing and the deploy artifacts use; its `component` is
pinned to `provisionless` so tags stay `provisionless-vX.Y.Z` even though the npm package is scoped.
The MCP server release publishes the agent tool package; its `component` is pinned to `mcp-server`
so the tag stays short even though the package is scoped. The API client release publishes the
generated TypeScript fetch client; its `component` is pinned to `api-client` so its tags are
`api-client-vX.Y.Z`.

### CLI package migration

The CLI npm package is `@provisionless/cli`. It was previously published as the unscoped
`provisionless` package. npm package names are immutable, so the rename is a new package rather than
a transfer. The old `provisionless` package is deprecated with a message pointing to
`@provisionless/cli`, receives no further versions, and its last version remains installable.

The rename does not change:

- the installed command: packages still install `provisionless`;
- the release tags (`provisionless-vX.Y.Z`);
- the deploy artifact names (`provisionless-admin-vX.Y.Z.zip`,
  `provisionless-api-vX.Y.Z.zip`, and `provisionless-vX.Y.Z-SHA256SUMS`);
- existing deployments or automation that invoke `provisionless`.

Install or upgrade with:

```bash
npm uninstall -g provisionless
npm install -g @provisionless/cli
provisionless --version
```

Or run a command without installing: `npx @provisionless/cli deploy`.

Private workspace packages (`@provisionless/admin`, `@provisionless/api`,
`@provisionless/design-system`, `@provisionless/tooling`, `@provisionless/website`) are deliberately
not in the manifest as individually pinned entries, so release-please ignores their package
versions. `@provisionless/core` is internal and is not released either; the CLI consumes it through
the workspace link. Changes to `admin`, `api`, `design-system`, and `core` still bump the root/CLI
release train so the shipped deploy artifacts and CLI version stay in sync. The website and tooling
paths are excluded from that train; the website deploys separately.

`separate-pull-requests` is disabled, and the linked root and CLI releases are merged into one
release pull request; the MCP server and API client releases can join the same pull request.

## Flow

1. Merge conventional commits to `main`.
2. The `Release Please` workflow opens or updates a release pull request with the version bumps and
   changelog entries (including the linked root and CLI release train).
3. Review the version bumps and changelogs, then merge the pull request.
4. release-please creates the tags and GitHub releases and records the new versions in
   `.release-please-manifest.json` and the changelogs.
5. Publishing steps (npm and deploy artifacts) run from the release that follows.

Release pull requests run the same required checks as any other pull request. The maintainer can
approve them or use the admin bypass to merge their own.

## End-to-end release gate

Release pull requests also run the `Deploy and verify` job, which deploys the upcoming CLI and its
deploy artifacts into a dedicated AWS test account, verifies the API, and tears the stack down. The
API-only scope avoids the CloudFront verification AWS requires for new accounts. The job waits for approval in the `e2e-deploy` environment, so an expensive run starts
only when you approve it. Its result is reported by the required `End-to-end deploy` check, so a
release pull request cannot merge until it passes. On other pull requests the check runs without
deploying and reports success. See [e2e-deploy.md](e2e-deploy.md) for the account setup, credentials,
runtime, and cost.

## Token

The workflow uses `RELEASE_PLEASE_TOKEN`, a fine-grained personal access token stored as a repository
secret.

`GITHUB_TOKEN` is not sufficient: pull requests created with it do not trigger `pull_request`
workflows, so the required CI checks never report and the release pull request cannot merge.

Create the token at <https://github.com/settings/personal-access-tokens/new>:

- Repository access: only `davematias/provisionless`.
- Permissions: Contents (read and write), Pull requests (read and write), Issues (read and write).
- Set an expiry and rotate the secret before it lapses.

Store it with:

```bash
gh secret set RELEASE_PLEASE_TOKEN --repo davematias/provisionless
```

If the workflow fails with `401` or `403`, check that the secret exists, the token has not expired,
and it still has the permissions above.

## Configuration

- `release-please-config.json` defines the packages, linked-version plugin, and the release type.
- `.release-please-manifest.json` tracks the current released version of each package. It starts at
  `0.0.0`; do not edit it by hand after the first release.

The first release is derived from the conventional commits since the beginning of the repository, so
it may be larger than later ones.

### Bootstrapping the first release

The root and CLI first releases were bootstrapped at `0.1.0` with `release-as`, because the node
releaser would otherwise start them at `1.0.0`. Those pins have been removed; later releases are
driven by conventional commits.

## Deploy artifacts

`provisionless deploy` needs two build outputs that are not part of the npm package: the admin
OpenNext output and the API Lambda deployment package. In a source checkout the CLI builds them
locally; anywhere else it downloads them from the GitHub release that matches its own version.

Each `provisionless-vX.Y.Z` release must carry:

| Asset                             | Contents                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `provisionless-admin-vX.Y.Z.zip`  | `packages/admin/.open-next`: output manifest, server/image/revalidation bundles, assets, and cache |
| `provisionless-api-vX.Y.Z.zip`    | The API Lambda deployment package (`index.mjs`)                                                    |
| `provisionless-vX.Y.Z-SHA256SUMS` | SHA-256 digests for the two archives, in `sha256sum` format                                        |

The `Release artifacts` workflow runs when a release is published and its tag starts with
`provisionless-v`. It checks that the tag version matches `packages/cli/package.json`, builds the
admin output and API bundle, writes the checksum file, and uploads all three assets to the release.
A mismatch fails the job instead of publishing artifacts for the wrong version.

### Runtime API URL

The admin app compiles `NEXT_PUBLIC_API_URL` into its client bundles and its Content-Security-Policy
header. The release artifact is therefore built once with a placeholder origin
(`https://api.provisionless.invalid`). When the CLI prepares the artifact for a deployment it
replaces that origin in the unpacked text files with the deployment's API URL. The result is cached
per CLI version and API URL, so later deploys reuse it without rebuilding or downloading again.

### CLI resolution and cache

- The version comes from the installed `packages/cli/package.json`.
- Assets are fetched from
  `https://github.com/davematias/provisionless/releases/download/provisionless-vX.Y.Z/`. Set
  `PROVISIONLESS_RELEASE_BASE_URL` to use another mirror; the CLI appends the tag to that value.
- The checksum file is downloaded first and cached. Every archive is verified before use. A cached
  archive that no longer matches is downloaded again, the checksum list is refreshed once, and a
  persistent mismatch fails with the expected and actual digests.
- Missing assets fail with the CLI version, expected asset name, and release tag, so an incomplete
  release is obvious.
- The cache lives in `PROVISIONLESS_CACHE_DIR` when set, otherwise:
  - macOS: `~/Library/Caches/provisionless`
  - Windows: `%LOCALAPPDATA%\provisionless\Cache`
  - Linux: `$XDG_CACHE_HOME/provisionless` or `~/.cache/provisionless`
- Layout: `vX.Y.Z/` holds the downloaded archives and checksum file, plus one
  `admin-<api-url-hash>/` directory per API URL. Delete the version directory to reclaim space;
  there is no automatic pruning.

Inside a Provisionless source checkout the CLI keeps using the local build (`open-next build` and an
API bundle from source), so development does not download artifacts. Outside a checkout the current
directory is the project root and `.provisionless` is written there.

## npm publishing

### Organization and scope

`@provisionless/cli`, `@provisionless/mcp-server`, and `@provisionless/api-client` publish under the
`@provisionless` npm organization. The organization must exist and the publishing account must be a
member with write access; create it at <https://www.npmjs.com/org/create> and verify access after
`npm login` with `npm org ls provisionless`. The old unscoped `provisionless` package is deprecated
and should not be published to again.

The `@provisionless/cli` package is published to npm by the same workflow as the deploy artifacts.
The `publish-npm` job runs after the deploy artifacts are attached and:

- checks that the package name is `@provisionless/cli` and the `provisionless-vX.Y.Z` tag matches
  `packages/cli/package.json`;
- confirms the release carries both archives and the checksum file;
- confirms the version is not already on npm;
- asserts the tarball contains only runtime files;
- publishes with provenance and public access.

### Package contents

`npm run build --workspace=@provisionless/cli` bundles the CLI with esbuild and inlines
`@provisionless/core`, so the published package has no dependency on that unpublished workspace
package. Only `dist/index.js` is published, alongside the automatically included `package.json`,
`README.md`, and a generated copy of the repository `LICENSE`. The release-artifact and
package-verification scripts stay in `dist` for CI but are excluded from the tarball. Check the
contents locally with:

```bash
npm run build --workspace=@provisionless/cli
npm run verify:package --workspace=@provisionless/cli -- --tag provisionless-vX.Y.Z
```

### First publish and authentication

Trusted publishing cannot be configured before the package exists, so a new package name needs a
bootstrap publish. The original `provisionless` package was bootstrapped with a granular npm access
token and then switched to OIDC; use the same flow for `@provisionless/cli`:

1. Create a granular token with read/write access to the `@provisionless` scope (including
   `@provisionless/cli`, and `@provisionless/mcp-server` if it still uses the token) plus 2FA
   bypass for CI, then store it:

   ```bash
   gh secret set NPM_TOKEN --repo davematias/provisionless
   ```

2. Dispatch the workflow from `main` for a CLI release tag whose version matches
   `packages/cli/package.json`. The workflow builds the ref it runs on, so an existing
   `provisionless-vX.Y.Z` release can bootstrap the scoped package without a new release:

   ```bash
   gh workflow run release-artifacts.yml --ref main -f tag=provisionless-vX.Y.Z
   ```

3. Verify the published package:

   ```bash
   npm view @provisionless/cli version
   npm install -g @provisionless/cli@X.Y.Z
   provisionless --version
   ```

Once the package exists, configure a trusted publisher at npmjs.com → `@provisionless/cli` →
Settings → Trusted publishing → GitHub Actions with user `davematias`, repository `provisionless`,
workflow `release-artifacts.yml`, and the `npm publish` action allowed. Then delete the `NPM_TOKEN`
secret; the workflow falls back to OIDC and still generates provenance. Restricting the package to
trusted publishers only is recommended once the switch works.

Alternatively, publish the first version manually from the matching commit with
`npm publish --workspace=@provisionless/cli --access public` (the interactive 2FA prompt
authenticates the publish), then configure the trusted publisher. The first manual publish does not
carry provenance.

### Deprecating the old package

After `@provisionless/cli` is published and using trusted publishing, deprecate the old package and
remove its trusted publisher at npmjs.com → `provisionless` → Settings → Trusted publishing. Do not
unpublish it; keep its last version installable so existing locks still resolve, with a deprecation
warning pointing at the new name:

```bash
npm deprecate provisionless@">=0.0.0" "Moved to @provisionless/cli. Install @provisionless/cli; the provisionless command is unchanged."
```

No further versions are published to `provisionless`, and the release workflow only targets
`@provisionless/cli`.

### MCP server package

`@provisionless/mcp-server` is published by `.github/workflows/release-mcp.yml` for
`mcp-server-vX.Y.Z` release tags. The job:

- checks that the tag matches `packages/mcp-server/package.json`;
- confirms the package name, public access, license, and bin metadata;
- confirms the version is not already on npm;
- asserts the tarball contains only `dist/`, `package.json`, `README.md`, `LICENSE`, and a
  release changelog;
- publishes with provenance.

Check the contents locally with:

```bash
npm run build --workspace=@provisionless/mcp-server
node packages/mcp-server/scripts/verify-package.mjs --tag mcp-server-vX.Y.Z
```

#### First publish and authentication

Trusted publishing cannot be configured before the package exists. Bootstrap the first version by
publishing it manually from the release tag; the interactive 2FA prompt authenticates the publish,
so no CI token is needed:

```bash
git fetch --tags
git checkout mcp-server-v0.1.0
npm ci
npm run build --workspace=@provisionless/mcp-server
npm publish --workspace=@provisionless/mcp-server --access public
```

The first version will not carry provenance. If that matters, set a granular `NPM_TOKEN` with
read/write access to `@provisionless` and dispatch the workflow instead, then remove the secret:

```bash
gh secret set NPM_TOKEN --repo davematias/provisionless
gh workflow run release-mcp.yml --ref main -f tag=mcp-server-v0.1.0
```

Verify the package:

```bash
npm view @provisionless/mcp-server version
npx -y @provisionless/mcp-server
```

The last command reports that `PROVISIONLESS_API_URL` is required, which confirms the package starts
without valid configuration. Then configure a trusted publisher at npmjs.com →
`@provisionless/mcp-server` → Settings → Trusted publishing → GitHub Actions with user `davematias`,
repository `provisionless`, workflow `release-mcp.yml`, and the `npm publish` action allowed. After
that, delete any bootstrap token and restrict both packages to trusted publishers.

### API client package

`@provisionless/api-client` is published by `.github/workflows/release-api-client.yml` for
`api-client-vX.Y.Z` release tags. The job:

- generates the client types from `openapi.json` as part of the package build;
- checks that the tag matches `packages/api-client/package.json`;
- confirms the package name, public access, license, repository directory, engines, publish files,
  and `main`/`types` entry points;
- confirms the version is not already on npm;
- asserts the tarball contains only `dist/`, `package.json`, `README.md`, `LICENSE`, and a release
  changelog;
- publishes with provenance.

Check the contents locally with:

```bash
npm run build --workspace=@provisionless/api-client
node packages/api-client/scripts/verify-package.mjs --tag api-client-vX.Y.Z
```

#### First publish and authentication

Trusted publishing cannot be configured before the package exists. Bootstrap the first version
from the matching release tag. A manual publish uses the interactive 2FA prompt and carries no
provenance:

```bash
git fetch --tags
git checkout api-client-v0.1.0
npm ci
npm run build --workspace=@provisionless/api-client
npm publish --workspace=@provisionless/api-client --access public
```

Alternatively, set a granular `NPM_TOKEN` with read/write access to `@provisionless` and dispatch
the workflow to publish with provenance:

```bash
gh secret set NPM_TOKEN --repo davematias/provisionless
gh workflow run release-api-client.yml --ref main -f tag=api-client-v0.1.0
```

Verify the package:

```bash
npm view @provisionless/api-client version
```

Then configure a trusted publisher at npmjs.com → `@provisionless/api-client` → Settings → Trusted
publishing → GitHub Actions with user `davematias`, repository `provisionless`, workflow
`release-api-client.yml`, and the `npm publish` action allowed. After that, delete any bootstrap
token and restrict the package to trusted publishers.

### Retrying a publish

`workflow_dispatch` with a release tag rebuilds the artifacts and retries the npm publish. Use
`release-artifacts.yml` for CLI tags, `release-mcp.yml` for MCP tags, and `release-api-client.yml` for
API client tags. They build from the ref they run on (pass `--ref main`), so they can bootstrap a
tag that predates packaging changes; the package version on that ref must still match the tag. They
fail loudly when the tag, package version, release assets, or npm version do not match.

## Verifying a release

- `gh run list --workflow "Release Please"` shows the workflow runs.
- The release pull request lists the version bumps and changelog entries.
- After merging it, `gh release list` and `git tag` show the new tags and releases.
- `.release-please-manifest.json` and the changelogs contain the released versions.
- `gh run list --workflow "Release artifacts"` shows the artifact job for the CLI release.
- `gh release view provisionless-vX.Y.Z` lists the admin archive, API archive, and checksum file.
- `sha256sum -c provisionless-vX.Y.Z-SHA256SUMS` succeeds in a directory with the two archives.
- `npm view @provisionless/cli version` reports the released CLI version.
- `npm install -g @provisionless/cli@X.Y.Z` then `provisionless --version` reports the released
  version.
- `npm view provisionless deprecated` reports the migration message pointing to
  `@provisionless/cli`.
- `npm view @provisionless/mcp-server version` reports the released MCP server version.
- `npx -y @provisionless/mcp-server` starts the server and reports missing configuration without
  environment variables.
- `npm view @provisionless/api-client version` reports the released API client version.
- Running the released CLI outside a checkout (`npx @provisionless/cli@X.Y.Z deploy --dry-run`)
  reports the artifacts being downloaded and verified on the first run and reused on the next.
