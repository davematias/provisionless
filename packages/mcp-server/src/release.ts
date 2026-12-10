/** Prefix of the GitHub releases that carry the MCP server. */
export const RELEASE_TAG_PREFIX = "mcp-server-v";

/** The npm package name published from this workspace. */
export const PACKAGE_NAME = "@provisionless/mcp-server";

/** Files that may appear in the published npm tarball. */
const ALLOWED_PACKAGE_FILES = new Set(["CHANGELOG.md", "LICENSE", "README.md", "package.json"]);

/** Extracts the version from an MCP server release tag, rejecting other tags. */
export function releaseVersionFromTag(tag: string): string {
  if (!tag.startsWith(RELEASE_TAG_PREFIX)) {
    throw new Error(`Expected a tag like ${RELEASE_TAG_PREFIX}X.Y.Z, got "${tag}".`);
  }
  const version = tag.slice(RELEASE_TAG_PREFIX.length);
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(version)) {
    throw new Error(`The release tag "${tag}" does not end in a semantic version.`);
  }
  return version;
}

/** Ensures the release tag and the package version describe the same release. */
export function verifyTagVersion(tag: string, version: string): string {
  const expected = releaseVersionFromTag(tag);
  if (expected !== version) {
    throw new Error(
      `The release tag ${tag} does not match packages/mcp-server/package.json version ${version}. Refusing to publish.`,
    );
  }
  return expected;
}

/** Returns the problems with the package metadata required for publishing. */
export function packageMetadataErrors(pkg: Record<string, unknown>): string[] {
  const errors: string[] = [];
  if (pkg.name !== PACKAGE_NAME) {
    errors.push(`Expected package name ${PACKAGE_NAME}, found ${String(pkg.name)}.`);
  }
  if (pkg.private === true) {
    errors.push("The package is marked private and cannot be published.");
  }
  if (pkg.license !== "AGPL-3.0") {
    errors.push(`Expected license AGPL-3.0, found ${String(pkg.license)}.`);
  }
  const publishConfig = pkg.publishConfig as { access?: unknown } | undefined;
  if (publishConfig?.access !== "public") {
    errors.push("publishConfig.access must be public.");
  }
  const bin = pkg.bin as Record<string, unknown> | undefined;
  if (bin?.["provisionless-mcp"] !== "dist/index.js") {
    errors.push("The provisionless-mcp bin must point at dist/index.js.");
  }
  return errors;
}

/** Returns the problems with a proposed npm package file list, if any. */
export function packageContentErrors(files: readonly string[]): string[] {
  const errors: string[] = [];
  const unexpected = files.filter(
    (file) => !file.startsWith("dist/") && !ALLOWED_PACKAGE_FILES.has(file),
  );
  if (unexpected.length > 0) {
    errors.push(`Unexpected files in the npm package: ${unexpected.join(", ")}.`);
  }
  for (const required of ["dist/index.js", "package.json", "README.md", "LICENSE"]) {
    if (!files.includes(required)) {
      errors.push(`The npm package is missing ${required}.`);
    }
  }
  return errors;
}
