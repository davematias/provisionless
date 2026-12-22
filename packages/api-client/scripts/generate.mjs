#!/usr/bin/env node
// Generates the TypeScript fetch client from the repository's openapi.json,
// or with --check verifies that the committed generated output is in sync.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(packageRoot, "../..");
const inputSpec = join(repoRoot, "openapi.json");
const configPath = join(packageRoot, "openapi-generator-config.json");
const outputDir = join(packageRoot, "src", "generated");

const check = process.argv.includes("--check");
const unknownArguments = process.argv.slice(2).filter((argument) => argument !== "--check");
if (unknownArguments.length > 0) {
  throw new Error(`Unknown option(s): ${unknownArguments.join(", ")}`);
}

function javaEnvironment() {
  const env = { ...process.env };
  if (env.JAVA_HOME) {
    env.PATH = `${join(env.JAVA_HOME, "bin")}${delimiter}${env.PATH ?? ""}`;
  }
  try {
    execFileSync("java", ["-version"], { env, stdio: "ignore" });
  } catch {
    throw new Error(
      "Java 11 or newer is required to run the OpenAPI Generator CLI. Install a JDK and make " +
        "`java` available on PATH or set JAVA_HOME. With Homebrew: " +
        "`brew install openjdk` and `export JAVA_HOME=/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home`.",
    );
  }
  return env;
}

function generatorCommand() {
  const cliRequire = createRequire(import.meta.url);
  const cliPackagePath = cliRequire.resolve("@openapitools/openapi-generator-cli/package.json");
  const cliPackage = JSON.parse(readFileSync(cliPackagePath, "utf8"));
  const bin =
    typeof cliPackage.bin === "string" ? cliPackage.bin : cliPackage.bin["openapi-generator-cli"];
  if (!bin) {
    throw new Error("Could not find the openapi-generator-cli binary.");
  }
  return [process.execPath, join(dirname(cliPackagePath), bin)];
}

function stripGeneratorMetadata(directory) {
  for (const entry of [".openapi-generator-ignore", ".openapi-generator"]) {
    rmSync(join(directory, entry), { recursive: true, force: true });
  }
}

function generate(targetDir, env) {
  const [command, cliScript] = generatorCommand();
  const args = [
    cliScript,
    "generate",
    "-i",
    inputSpec,
    "-g",
    "typescript-fetch",
    "-o",
    targetDir,
    "-c",
    configPath,
    "--global-property",
    "apiDocs=false,modelDocs=false",
  ];
  if (!check) {
    execFileSync(command, args, { cwd: packageRoot, env, stdio: "inherit" });
    stripGeneratorMetadata(targetDir);
    return;
  }
  try {
    execFileSync(command, args, { cwd: packageRoot, env, stdio: "pipe" });
  } catch (error) {
    const stderr = error?.stderr?.toString().trim();
    const stdout = error?.stdout?.toString().trim();
    throw new Error(`OpenAPI Generator failed${stderr || stdout ? `:\n${stderr || stdout}` : "."}`);
  }
  stripGeneratorMetadata(targetDir);
}

function listFiles(directory) {
  if (!existsSync(directory)) {
    return [];
  }
  const files = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...listFiles(path));
    } else {
      files.push(path);
    }
  }
  return files;
}

function compareDirectories(expectedDir, actualDir) {
  const expected = new Map(
    listFiles(expectedDir).map((file) => [relative(expectedDir, file), file]),
  );
  const actual = new Map(listFiles(actualDir).map((file) => [relative(actualDir, file), file]));
  const problems = [];
  for (const [relativePath, expectedFile] of expected) {
    const actualFile = actual.get(relativePath);
    if (!actualFile) {
      problems.push(`missing: ${relativePath}`);
    } else if (!readFileSync(expectedFile).equals(readFileSync(actualFile))) {
      problems.push(`changed: ${relativePath}`);
    }
  }
  for (const relativePath of actual.keys()) {
    if (!expected.has(relativePath)) {
      problems.push(`unexpected: ${relativePath}`);
    }
  }
  return problems.sort();
}

function main() {
  const env = javaEnvironment();
  if (!check) {
    rmSync(outputDir, { recursive: true, force: true });
    mkdirSync(outputDir, { recursive: true });
    generate(outputDir, env);
    process.stdout.write(`Generated ${relative(repoRoot, outputDir)} from openapi.json.\n`);
    return;
  }

  const stagingDir = mkdtempSync(join(tmpdir(), "provisionless-api-client-"));
  try {
    generate(stagingDir, env);
    const problems = compareDirectories(outputDir, stagingDir);
    if (problems.length > 0) {
      throw new Error(
        "The committed API client is out of date with openapi.json. Run " +
          "`npm run api-client:generate` and commit the result.\n" +
          problems.map((problem) => `  - ${problem}`).join("\n"),
      );
    }
    process.stdout.write("The committed API client matches openapi.json.\n");
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
