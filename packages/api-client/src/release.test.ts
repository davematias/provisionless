import { expect, it } from "vitest";

import {
  packageContentErrors,
  packageMetadataErrors,
  releaseVersionFromTag,
  verifyTagVersion,
} from "./release.ts";

const PACKAGE = {
  name: "@provisionless/api-client",
  version: "0.1.0",
  license: "AGPL-3.0",
  publishConfig: { access: "public" },
  repository: { directory: "packages/api-client" },
  engines: { node: ">=22.0.0" },
  files: ["dist"],
  main: "./dist/index.js",
  types: "./dist/index.d.ts",
};

it("extracts the version from an API client release tag", () => {
  expect(releaseVersionFromTag("api-client-v0.1.0")).toBe("0.1.0");
  expect(releaseVersionFromTag("api-client-v1.2.3-beta.1")).toBe("1.2.3-beta.1");
});

it("rejects tags that are not API client releases", () => {
  expect(() => releaseVersionFromTag("provisionless-v0.1.0")).toThrow(
    /Expected a tag like api-client-vX\.Y\.Z/,
  );
  expect(() => releaseVersionFromTag("api-client-vnext")).toThrow(/semantic version/);
});

it("fails when the tag and package version differ", () => {
  expect(verifyTagVersion("api-client-v0.2.0", "0.2.0")).toBe("0.2.0");
  expect(() => verifyTagVersion("api-client-v0.2.0", "0.1.0")).toThrow(
    /does not match packages\/api-client\/package\.json version 0\.1\.0/,
  );
});

it("accepts publishable package metadata", () => {
  expect(packageMetadataErrors(PACKAGE)).toEqual([]);
});

it("reports private, misnamed, or misconfigured packages", () => {
  expect(
    packageMetadataErrors({
      ...PACKAGE,
      name: "provisionless-api-client",
      private: true,
      license: "MIT",
      publishConfig: { access: "restricted" },
      repository: { directory: "packages/mcp-server" },
      engines: {},
      files: ["dist", "src"],
      main: "./dist/other.js",
      types: "./dist/other.d.ts",
    }),
  ).toEqual([
    "Expected package name @provisionless/api-client, found provisionless-api-client.",
    "The package is marked private and cannot be published.",
    "Expected license AGPL-3.0, found MIT.",
    "publishConfig.access must be public.",
    "repository.directory must be packages/api-client.",
    "engines.node must declare the supported Node.js version.",
    'files must be exactly ["dist"].',
    "main must be ./dist/index.js.",
    "types must be ./dist/index.d.ts.",
  ]);
});

it("accepts a package with only runtime files", () => {
  expect(
    packageContentErrors([
      "LICENSE",
      "README.md",
      "package.json",
      "dist/index.js",
      "dist/index.d.ts",
      "dist/generated/runtime.js",
    ]),
  ).toEqual([]);
});

it("reports unexpected files in the package", () => {
  expect(
    packageContentErrors([
      "LICENSE",
      "README.md",
      "package.json",
      "dist/index.js",
      "dist/index.d.ts",
      "src/index.ts",
    ]),
  ).toEqual(["Unexpected files in the npm package: src/index.ts."]);
});

it("reports missing runtime files", () => {
  expect(packageContentErrors(["LICENSE", "package.json", "README.md"])).toEqual([
    "The npm package is missing dist/index.js.",
    "The npm package is missing dist/index.d.ts.",
  ]);
});
