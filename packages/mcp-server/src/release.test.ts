import { expect, it } from "vitest";

import {
  packageContentErrors,
  packageMetadataErrors,
  releaseVersionFromTag,
  verifyTagVersion,
} from "./release.ts";

const PACKAGE = {
  name: "@provisionless/mcp-server",
  version: "0.1.0",
  license: "AGPL-3.0",
  publishConfig: { access: "public" },
  bin: { "provisionless-mcp": "dist/index.js" },
};

it("extracts the version from an MCP server release tag", () => {
  expect(releaseVersionFromTag("mcp-server-v0.1.0")).toBe("0.1.0");
  expect(releaseVersionFromTag("mcp-server-v1.2.3-beta.1")).toBe("1.2.3-beta.1");
});

it("rejects tags that are not MCP server releases", () => {
  expect(() => releaseVersionFromTag("provisionless-v0.1.0")).toThrow(
    /Expected a tag like mcp-server-vX\.Y\.Z/,
  );
  expect(() => releaseVersionFromTag("mcp-server-vnext")).toThrow(/semantic version/);
});

it("fails when the tag and package version differ", () => {
  expect(verifyTagVersion("mcp-server-v0.2.0", "0.2.0")).toBe("0.2.0");
  expect(() => verifyTagVersion("mcp-server-v0.2.0", "0.1.0")).toThrow(
    /does not match packages\/mcp-server\/package\.json version 0\.1\.0/,
  );
});

it("accepts publishable package metadata", () => {
  expect(packageMetadataErrors(PACKAGE)).toEqual([]);
});

it("reports private, misnamed, or misconfigured packages", () => {
  expect(
    packageMetadataErrors({
      ...PACKAGE,
      name: "provisionless-mcp",
      private: true,
      license: "MIT",
      publishConfig: { access: "restricted" },
      bin: { "provisionless-mcp": "dist/other.js" },
    }),
  ).toEqual([
    "Expected package name @provisionless/mcp-server, found provisionless-mcp.",
    "The package is marked private and cannot be published.",
    "Expected license AGPL-3.0, found MIT.",
    "publishConfig.access must be public.",
    "The provisionless-mcp bin must point at dist/index.js.",
  ]);
});

it("accepts a package with only runtime files", () => {
  expect(
    packageContentErrors([
      "LICENSE",
      "README.md",
      "package.json",
      "dist/index.js",
      "dist/openapi.js",
      "dist/openapi.d.ts",
    ]),
  ).toEqual([]);
});

it("reports unexpected files in the package", () => {
  expect(
    packageContentErrors(["LICENSE", "README.md", "package.json", "dist/index.js", "src/index.ts"]),
  ).toEqual(["Unexpected files in the npm package: src/index.ts."]);
});

it("reports missing runtime files", () => {
  expect(packageContentErrors(["LICENSE", "package.json", "README.md"])).toEqual([
    "The npm package is missing dist/index.js.",
  ]);
  expect(packageContentErrors(["LICENSE", "dist/index.js", "README.md"])).toEqual([
    "The npm package is missing package.json.",
  ]);
  expect(packageContentErrors(["README.md", "package.json", "dist/index.js"])).toEqual([
    "The npm package is missing LICENSE.",
  ]);
});
