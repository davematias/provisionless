import { expect, it, vi } from "vitest";

import nextConfig from "../../next.config.ts";

const docsLlms = vi.hoisted(() => ({
  files: async () => [
    "/llms.txt",
    "/llms-full.txt",
    "/docs.md",
    "/docs/getting-started.md",
    "/docs/my%20page.md",
  ],
  serve: async (path: string) => {
    if (path === "/llms.txt") {
      return new Response("# Documentation\n\n- [Getting started](/docs/getting-started.md)\n", {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    if (path === "/llms-full.txt") {
      return new Response("# Getting started (/docs/getting-started)\n\nDeploy Provisionless.\n", {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    if (path === "/docs/getting-started.md") {
      return new Response("# Getting started\n", {
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      });
    }
    if (path === "/docs.md") {
      return new Response("# Documentation\n", {
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      });
    }
    return undefined;
  },
}));

vi.mock("../lib/source.ts", () => ({ docsLlms }));

import { GET as getFull } from "./llms-full.txt/route.ts";
import { GET as getIndex } from "./llms.txt/route.ts";
import { GET as getMarkdown, generateStaticParams } from "./llms.mdx/[...path]/route.ts";

it("serves the llms.txt index as plain text with Markdown links", async () => {
  const response = await getIndex();

  expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
  expect(await response.text()).toContain("[Getting started](/docs/getting-started.md)");
});

it("serves the concatenated llms-full.txt content as plain text", async () => {
  const response = await getFull();

  expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
  expect(await response.text()).toContain("Deploy Provisionless.");
});

it("serves per-page Markdown with the Markdown content type and 404s unknown paths", async () => {
  const response = await getMarkdown(
    new Request("http://localhost/llms.mdx/docs/getting-started.md"),
    {
      params: Promise.resolve({ path: ["docs", "getting-started.md"] }),
    },
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
  expect(await response.text()).toBe("# Getting started\n");

  const missing = await getMarkdown(new Request("http://localhost/llms.mdx/docs/missing.md"), {
    params: Promise.resolve({ path: ["docs", "missing.md"] }),
  });
  expect(missing.status).toBe(404);
});

it("prerenders Markdown files and excludes the text index files", async () => {
  await expect(generateStaticParams()).resolves.toEqual([
    { path: ["docs.md"] },
    { path: ["docs", "getting-started.md"] },
    { path: ["docs", "my page.md"] },
  ]);
});

it("rewrites docs Markdown paths to the llms route", async () => {
  const rewrites = typeof nextConfig.rewrites === "function" ? await nextConfig.rewrites() : [];
  expect(rewrites).toEqual(
    expect.arrayContaining([
      { source: "/docs.md", destination: "/llms.mdx/docs.md" },
      { source: "/docs/:path*.md", destination: "/llms.mdx/docs/:path*.md" },
      { source: "/docs/:path*.txt", destination: "/llms.mdx/docs/:path*.txt" },
    ]),
  );
});
