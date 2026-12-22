/** Prefix of the GitHub releases that carry the API client. */
export const RELEASE_TAG_PREFIX = "api-client-v";

/** The npm package name published from this workspace. */
export const PACKAGE_NAME = "@provisionless/api-client";

/** Files that may appear in the published npm tarball. */
const ALLOWED_PACKAGE_FILES = new Set(["CHANGELOG.md", "LICENSE", "README.md", "package.json"]);

/** Extracts the version from an API client release tag, rejecting other tags. */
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
      `The release tag ${tag} does not match packages/api-client/package.json version ${version}. Refusing to publish.`,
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
  const repository = pkg.repository as { directory?: unknown } | undefined;
  if (repository?.directory !== "packages/api-client") {
    errors.push("repository.directory must be packages/api-client.");
  }
  const engines = pkg.engines as { node?: unknown } | undefined;
  if (typeof engines?.node !== "string" || engines.node.trim() === "") {
    errors.push("engines.node must declare the supported Node.js version.");
  }
  if (!Array.isArray(pkg.files) || pkg.files.length !== 1 || pkg.files[0] !== "dist") {
    errors.push('files must be exactly ["dist"].');
  }
  if (pkg.main !== "./dist/index.js") {
    errors.push("main must be ./dist/index.js.");
  }
  if (pkg.types !== "./dist/index.d.ts") {
    errors.push("types must be ./dist/index.d.ts.");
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
  for (const required of [
    "dist/index.js",
    "dist/index.d.ts",
    "package.json",
    "README.md",
    "LICENSE",
  ]) {
    if (!files.includes(required)) {
      errors.push(`The npm package is missing ${required}.`);
    }
  }
  return errors;
}
