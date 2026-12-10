#!/usr/bin/env node
// Verifies the MCP server release tag, package metadata, and npm tarball contents.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { packageContentErrors, packageMetadataErrors, verifyTagVersion } from "../dist/release.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function parseArguments(argv) {
  const values = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const argument = argv[index];
    const value = argv[index + 1];
    if (!argument || !["--tag", "--root"].includes(argument)) {
      throw new Error(`Unknown option "${argument ?? ""}".`);
    }
    if (!value) {
      throw new Error(`${argument} requires a value.`);
    }
    values.set(argument, value);
  }
  const tag = values.get("--tag");
  if (!tag) {
    throw new Error("Usage: verify-package.mjs --tag <mcp-server-vX.Y.Z> [--root <dir>]");
  }
  return { tag, root: values.get("--root") ?? root };
}

function main() {
  const options = parseArguments(process.argv.slice(2));
  const pkg = JSON.parse(readFileSync(join(options.root, "package.json"), "utf8"));
  const metadataErrors = packageMetadataErrors(pkg);
  if (metadataErrors.length > 0) {
    throw new Error(metadataErrors.join("\n"));
  }

  verifyTagVersion(options.tag, String(pkg.version));

  const output = execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd: options.root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  const [report] = JSON.parse(output);
  const files = (report?.files ?? []).flatMap((file) => (file.path ? [file.path] : []));
  if (files.length === 0) {
    throw new Error("npm pack reported no files; run the build before verifying the package.");
  }
  const contentErrors = packageContentErrors(files);
  if (contentErrors.length > 0) {
    throw new Error(contentErrors.join("\n"));
  }

  process.stdout.write(`${pkg.name}@${pkg.version} contains: ${files.join(", ")}\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
