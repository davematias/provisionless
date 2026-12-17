import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const docsRoot = join(dirname(fileURLToPath(import.meta.url)), "../../content/docs");
const cliRoot = join(docsRoot, "cli");

function readCliPage(name: string): string {
  return readFileSync(join(cliRoot, `${name}.mdx`), "utf8");
}

function frontmatter(source: string): { title?: string; description?: string } {
  const match = /^---\n([\s\S]*?)\n---/.exec(source);
  const result: { title?: string; description?: string } = {};
  for (const line of (match?.[1] ?? "").split("\n")) {
    const entry = /^(title|description):\s*(.*)$/.exec(line);
    if (entry?.[1]) {
      result[entry[1] as "title" | "description"] = entry[2]?.replace(/^["']|["']$/g, "");
    }
  }
  return result;
}

const CLI_PAGES = ["index", "deploy", "domains", "inspect", "undeploy", "reference"];

describe("CLI documentation", () => {
  it("is registered in the docs navigation and has matching page files", () => {
    const rootMeta = JSON.parse(readFileSync(join(docsRoot, "meta.json"), "utf8")) as {
      pages: string[];
    };
    const cliMeta = JSON.parse(readFileSync(join(cliRoot, "meta.json"), "utf8")) as {
      title: string;
      description: string;
      pages: string[];
    };
    const files = readdirSync(cliRoot)
      .filter((name) => name.endsWith(".mdx"))
      .map((name) => name.replace(/\.mdx$/, ""))
      .sort();

    expect(rootMeta.pages).toContain("cli");
    expect(cliMeta.title).toBe("CLI");
    expect(cliMeta.description.length).toBeGreaterThan(0);
    expect(cliMeta.pages).toEqual(CLI_PAGES);
    expect([...cliMeta.pages].sort()).toEqual(files);
  });

  it("gives every CLI page a unique title, description, and sectioned content", () => {
    const pages = CLI_PAGES.map((name) => ({ name, source: readCliPage(name) }));
    const titles = pages.map(({ source }) => frontmatter(source).title);
    const descriptions = pages.map(({ source }) => frontmatter(source).description);

    for (const { name, source } of pages) {
      const meta = frontmatter(source);
      expect(meta.title, `${name} title`).toBeTruthy();
      expect(meta.description, `${name} description`).toBeTruthy();
      const body = source.replace(/^---[\s\S]*?---/, "").replace(/```[\s\S]*?```/g, "");
      expect(body, `${name} headings`).toMatch(/^## /m);
      expect(body, `${name} top-level heading`).not.toMatch(/^# /m);
    }
    expect(new Set(titles).size).toBe(pages.length);
    expect(new Set(descriptions).size).toBe(pages.length);
  });

  it("documents every command, deploy option, and cross-command flag", () => {
    const allText = CLI_PAGES.map(readCliPage).join("\n\n");

    for (const command of ["deploy", "undeploy", "list", "status", "help", "--version"]) {
      expect(allText).toContain(command);
    }
    for (const option of [
      "-r, --region",
      "-p, --prefix",
      "--media-bucket",
      "--email-from",
      "--alarm-email",
      "--admin-domain",
      "--api-domain",
      "--hosted-zone",
      "--cloudflare-zone",
      "--no-domains",
      "--no-admin",
      "--log-retention",
      "--lambda-memory",
      "--api-log-level",
      "--test-user-username",
      "--test-user-password",
      "--test-user-email",
      "--preflight",
      "--dry-run",
      "--keep-data",
      "--no-keep-data",
      "--delete-logs",
      "-y, --yes",
      "--no-check",
      "--json",
    ]) {
      expect(allText, `missing ${option}`).toContain(option);
    }
  });

  it("documents configuration, DNS providers, artifacts, permissions, and limitations", () => {
    const allText = CLI_PAGES.map(readCliPage).join("\n\n");

    for (const required of [
      "@provisionless/cli",
      "CLOUDFLARE_API_TOKEN",
      "PROVISIONLESS_CACHE_DIR",
      "PROVISIONLESS_RELEASE_BASE_URL",
      ".provisionless",
      "jwtSecret",
      "provisionless-vX.Y.Z",
      "provisionless-api-vX.Y.Z.zip",
      "provisionless-admin-vX.Y.Z.zip",
      "PROVISIONLESS_CACHE_DIR",
      "SimulatePrincipalPolicy",
      "Cloudflare DNS records are not",
      "Limitations and caveats",
      "Option combinations",
      "Admin certificate",
      "API certificate",
      "Manual DNS flow",
      "provisionless help --json",
    ]) {
      expect(allText, `missing ${required}`).toContain(required);
    }
  });
});
