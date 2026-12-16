import { expect, it } from "vitest";

import nextConfig from "../../next.config.ts";
import { securityHeaders, type SecurityHeader } from "./security-headers.ts";

function headerMap(headers: SecurityHeader[]): Map<string, string> {
  return new Map(headers.map((header) => [header.key, header.value]));
}

function policy(options: Parameters<typeof securityHeaders>[0] = {}): string {
  return headerMap(securityHeaders(options)).get("Content-Security-Policy") ?? "";
}

it("sends every baseline security header", () => {
  const headers = headerMap(securityHeaders());

  expect([...headers.keys()].sort()).toEqual(
    [
      "Content-Security-Policy",
      "Permissions-Policy",
      "Referrer-Policy",
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "X-Frame-Options",
    ].sort(),
  );
  expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  expect(headers.get("X-Frame-Options")).toBe("DENY");
  expect(headers.get("Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
  expect(headers.get("Permissions-Policy")).toContain("camera=()");
  expect(headers.get("Permissions-Policy")).toContain("geolocation=()");
  expect(headers.get("Permissions-Policy")).toContain("microphone=()");
});

it("locks the document down to its own origin", () => {
  const value = policy();

  expect(value).toContain("default-src 'self'");
  expect(value).toContain("frame-ancestors 'none'");
  expect(value).toContain("object-src 'none'");
  expect(value).toContain("base-uri 'self'");
  expect(value).toContain("form-action 'self'");
});

it("allows the inline scripts and styles Next.js and the theme script need", () => {
  const value = policy();

  expect(value).toContain("script-src 'self' 'unsafe-inline'");
  expect(value).toContain("style-src 'self' 'unsafe-inline'");
  expect(value).not.toContain("'unsafe-eval'");
});

it("keeps connect-src on the site's own origin", () => {
  expect(policy()).toContain("connect-src 'self'");
  expect(policy()).not.toContain("ws://");
});

it("relaxes eval and websocket sources for development only", () => {
  const value = policy({ isDevelopment: true });

  expect(value).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
  expect(value).toContain("ws://localhost:*");
  expect(value).toContain("http://localhost:*");
});

it("keeps Google Tag Manager and Analytics origins out when analytics is disabled", () => {
  const value = policy();

  expect(value).not.toContain("googletagmanager.com");
  expect(value).not.toContain("google-analytics.com");
  expect(value).not.toContain("analytics.google.com");
});

it("allows only the GA4 Google Tag Manager and Analytics origins when analytics is enabled", () => {
  const value = policy({ analytics: true });
  const directives = new Map(
    value.split("; ").map((directive) => {
      const [name, ...sources] = directive.split(" ");
      return [name ?? "", sources];
    }),
  );

  expect(directives.get("script-src")).toEqual([
    "'self'",
    "'unsafe-inline'",
    "https://*.googletagmanager.com",
  ]);
  expect(directives.get("img-src")).toEqual([
    "'self'",
    "data:",
    "blob:",
    "https://*.google-analytics.com",
    "https://*.googletagmanager.com",
  ]);
  expect(directives.get("connect-src")).toEqual([
    "'self'",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.googletagmanager.com",
  ]);
  expect(directives.get("default-src")).toEqual(["'self'"]);
  expect(directives.get("frame-src")).toBeUndefined();
  expect(value).not.toContain("doubleclick");
});

it("combines development and analytics sources without loosening other directives", () => {
  const value = policy({ isDevelopment: true, analytics: true });

  expect(value).toContain(
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.googletagmanager.com",
  );
  expect(value).toContain("ws://localhost:* http://localhost:* https://*.google-analytics.com");
  expect(value).toContain("frame-ancestors 'none'");
});

it("serves the headers for every route through next.config", async () => {
  const rules = await nextConfig.headers?.();

  expect(rules).toHaveLength(1);
  expect(rules?.[0]?.source).toBe("/(.*)");
  const headers = headerMap(rules?.[0]?.headers ?? []);
  expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  expect(headers.get("X-Frame-Options")).toBe("DENY");
});
