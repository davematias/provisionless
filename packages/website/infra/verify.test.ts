import { describe, expect, it } from "vitest";

import { securityHeaders } from "../src/lib/security-headers.ts";
import { verifyWebsite } from "./verify.ts";

function successHeaders(analytics = false): Headers {
  const headers = new Headers();
  for (const header of securityHeaders({ isDevelopment: false, analytics })) {
    headers.set(header.key, header.value);
  }
  return headers;
}

function responseWithHeaders(body: string, status = 200, headers = successHeaders()): Response {
  return new Response(body, { status, headers });
}

describe("verifyWebsite", () => {
  it("passes when canonical pages, search, security headers, and alternate redirects work", async () => {
    const requested: string[] = [];
    const result = await verifyWebsite({
      canonicalUrl: "https://provisionless.dev/",
      alternateUrl: "https://www.provisionless.dev",
      fetchImpl: async (input, init) => {
        requested.push(`${init?.redirect ?? ""}:${input}`);
        const url = new URL(input);
        if (url.hostname === "www.provisionless.dev") {
          return new Response(null, {
            status: 301,
            headers: { location: `https://provisionless.dev${url.pathname}${url.search}` },
          });
        }
        if (url.pathname === "/api/search") {
          const headers = successHeaders();
          headers.set("content-type", "application/json");
          return new Response("[]", { status: 200, headers });
        }
        return responseWithHeaders("<html>ok</html>");
      },
    });

    expect(result.ok).toBe(true);
    expect(result.checks).toHaveLength(10);
    expect(result.checks.every((check) => check.ok)).toBe(true);
    expect(requested).toContain("manual:https://provisionless.dev/docs/getting-started");
    expect(requested).toContain("manual:https://provisionless.dev/api/search?query=serverless");
    expect(requested).toContain("manual:https://www.provisionless.dev/docs?from=alternate");
  });

  it("reports missing security headers, bad statuses, and wrong redirects", async () => {
    const headersWithoutCsp = successHeaders();
    headersWithoutCsp.delete("Content-Security-Policy");
    const result = await verifyWebsite({
      canonicalUrl: "https://provisionless.dev",
      alternateUrl: "https://www.provisionless.dev",
      fetchImpl: async (input) => {
        const url = new URL(input);
        if (url.hostname === "www.provisionless.dev") {
          return new Response(null, {
            status: 302,
            headers: { location: "https://elsewhere.example/" },
          });
        }
        if (url.pathname === "/docs") {
          return responseWithHeaders("", 200, headersWithoutCsp);
        }
        if (url.pathname === "/api/search") {
          const headers = successHeaders();
          headers.set("content-type", "text/plain");
          return new Response("not json", { status: 200, headers });
        }
        return responseWithHeaders("ok");
      },
    });

    expect(result.ok).toBe(false);
    expect(result.checks.find((check) => check.name === "GET /docs")).toMatchObject({
      ok: false,
      detail: expect.stringContaining("empty"),
    });
    expect(
      result.checks.find((check) => check.name === "GET /api/search?query=serverless"),
    ).toMatchObject({
      ok: false,
      detail: expect.stringContaining("not JSON"),
    });
    expect(result.checks.find((check) => check.name === "security headers on /docs")).toMatchObject(
      {
        ok: false,
        detail: expect.stringContaining("Content-Security-Policy: missing"),
      },
    );
    expect(
      result.checks.find(
        (check) => check.name === "redirect /docs?from=alternate from alternate host",
      ),
    ).toMatchObject({
      ok: false,
      detail: expect.stringContaining("expected 301"),
    });
  });

  it("expects the GA4 CSP origins when analytics verification is enabled", async () => {
    const withAnalytics = await verifyWebsite({
      canonicalUrl: "https://provisionless.dev",
      analytics: true,
      fetchImpl: async (input) => {
        const url = new URL(input);
        if (url.pathname === "/api/search") {
          const headers = successHeaders(true);
          headers.set("content-type", "application/json");
          return new Response("[]", { status: 200, headers });
        }
        return responseWithHeaders("ok", 200, successHeaders(true));
      },
    });
    expect(withAnalytics.ok).toBe(true);

    const withoutAnalytics = await verifyWebsite({
      canonicalUrl: "https://provisionless.dev",
      analytics: true,
      fetchImpl: async (input) => {
        const url = new URL(input);
        if (url.pathname === "/api/search") {
          const headers = successHeaders(false);
          headers.set("content-type", "application/json");
          return new Response("[]", { status: 200, headers });
        }
        return responseWithHeaders("ok", 200, successHeaders(false));
      },
    });
    expect(withoutAnalytics.ok).toBe(false);
    expect(
      withoutAnalytics.checks.find((check) => check.name === "security headers on /"),
    ).toMatchObject({ ok: false, detail: expect.stringContaining("Content-Security-Policy") });
  });

  it("captures network errors per check", async () => {
    const result = await verifyWebsite({
      canonicalUrl: "https://provisionless.dev",
      fetchImpl: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    });
    expect(result.ok).toBe(false);
    expect(result.checks[0]).toMatchObject({ ok: false, detail: "connect ECONNREFUSED" });
  });
});
