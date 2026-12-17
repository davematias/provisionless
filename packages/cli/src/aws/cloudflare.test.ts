import { describe, expect, it } from "vitest";

import {
  CloudflareDns,
  assertHostnamesInCloudflareZone,
  hostnameInCloudflareZone,
  isCloudflareZoneId,
  isValidCloudflareZone,
  managedCloudflareHostnames,
  resolveCloudflareToken,
} from "./cloudflare.ts";

const TOKEN = "cf-secret-token-value";
const ZONE_ID = "0123456789abcdef0123456789abcdef";

interface CloudflareRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  proxied: boolean;
  ttl: number;
}

interface ZoneFixture {
  id: string;
  name: string;
  status?: string;
}

function jsonResponse(result: unknown, success = true, errors: unknown[] = []): Response {
  return new Response(JSON.stringify({ success, result, errors }), {
    status: success ? 200 : 403,
    headers: { "content-type": "application/json" },
  });
}

function fakeCloudflare(options: { zones?: ZoneFixture[]; records?: CloudflareRecord[] } = {}) {
  const zones = options.zones ?? [
    { id: ZONE_ID, name: "example.com", status: "active" },
    { id: "11112222333344445555666677778888", name: "paused.example", status: "pending" },
  ];
  const records = [...(options.records ?? [])];
  const requests: Array<{
    method: string;
    url: string;
    auth?: string;
    body?: Record<string, unknown>;
  }> = [];
  let nextId = 1;

  const fetchImpl = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    const body = init?.body
      ? (JSON.parse(String(init.body)) as Record<string, unknown>)
      : undefined;
    requests.push({
      method,
      url: input,
      ...(headers.get("authorization") ? { auth: headers.get("authorization") ?? undefined } : {}),
      ...(body ? { body } : {}),
    });
    const path = url.pathname.replace("/client/v4", "");

    if (method === "GET" && path === "/zones") {
      const name = url.searchParams.get("name");
      return jsonResponse(zones.filter((zone) => zone.status === "active" && zone.name === name));
    }
    if (method === "GET" && /^\/zones\/[^/]+$/.test(path)) {
      const id = path.split("/").pop();
      const zone = zones.find((candidate) => candidate.id === id);
      return zone
        ? jsonResponse(zone)
        : jsonResponse(null, false, [{ code: 1000, message: "not found" }]);
    }
    if (method === "GET" && path.endsWith("/dns_records")) {
      const name = url.searchParams.get("name");
      return jsonResponse(records.filter((record) => record.name === name));
    }
    if (method === "POST" && path.endsWith("/dns_records")) {
      const created: CloudflareRecord = {
        id: `rec-${nextId++}`,
        type: String(body?.type),
        name: String(body?.name),
        content: String(body?.content),
        proxied: Boolean(body?.proxied),
        ttl: Number(body?.ttl),
      };
      records.push(created);
      return jsonResponse(created);
    }
    if (method === "PUT" || method === "DELETE") {
      const id = path.split("/").pop();
      const index = records.findIndex((record) => record.id === id);
      if (index < 0)
        return jsonResponse(null, false, [{ code: 81044, message: "record not found" }]);
      if (method === "DELETE") {
        records.splice(index, 1);
        return jsonResponse({ id });
      }
      records[index] = {
        ...(records[index] as CloudflareRecord),
        type: String(body?.type),
        name: String(body?.name),
        content: String(body?.content),
        proxied: Boolean(body?.proxied),
        ttl: Number(body?.ttl),
      };
      return jsonResponse(records[index]);
    }
    return jsonResponse(null, false, [{ code: 9999, message: "unexpected request" }]);
  };

  return { fetchImpl, records, requests, zones };
}

describe("Cloudflare zone helpers", () => {
  it("validates zone names and ids", () => {
    expect(isValidCloudflareZone("example.com")).toBe(true);
    expect(isValidCloudflareZone(ZONE_ID)).toBe(true);
    expect(isValidCloudflareZone("not a zone")).toBe(false);
    expect(isCloudflareZoneId(ZONE_ID)).toBe(true);
    expect(isCloudflareZoneId("example.com")).toBe(false);
  });

  it("expands managed hostnames with the admin www sibling and API domain", () => {
    expect(
      managedCloudflareHostnames({ adminDomain: "example.com", apiDomain: "api.example.com" }),
    ).toEqual(["example.com", "www.example.com", "api.example.com"]);
    expect(managedCloudflareHostnames({ adminDomain: "www.example.com" })).toEqual([
      "www.example.com",
      "example.com",
    ]);
    expect(managedCloudflareHostnames({})).toEqual([]);
  });

  it("checks hostnames belong to the zone and rejects outside domains", () => {
    expect(hostnameInCloudflareZone("api.example.com", "example.com")).toBe(true);
    expect(hostnameInCloudflareZone("example.com", "example.com")).toBe(true);
    expect(hostnameInCloudflareZone("api.example.com.evil.test", "example.com")).toBe(false);
    expect(() =>
      assertHostnamesInCloudflareZone(["admin.example.com", "api.other.test"], "example.com"),
    ).toThrow(/does not cover api\.other\.test/);
    expect(() =>
      assertHostnamesInCloudflareZone(["admin.example.com", "www.example.com"], "example.com"),
    ).not.toThrow();
  });
});

describe("CloudflareDns", () => {
  it("requires a token from the environment", () => {
    expect(() => resolveCloudflareToken({})).toThrow(/CLOUDFLARE_API_TOKEN is required/);
    expect(() => resolveCloudflareToken({ CLOUDFLARE_API_TOKEN: "  " })).toThrow(
      /Zone:Read and DNS:Edit/,
    );
    expect(resolveCloudflareToken({ CLOUDFLARE_API_TOKEN: " token " })).toBe("token");
    expect(() => new CloudflareDns("")).toThrow(/CLOUDFLARE_API_TOKEN is required/);
  });

  it("resolves an active zone by name and by id, rejecting inactive or missing zones", async () => {
    const fake = fakeCloudflare();
    const dns = new CloudflareDns(TOKEN, fake.fetchImpl);

    await expect(dns.resolveZone("example.com")).resolves.toEqual({
      id: ZONE_ID,
      name: "example.com",
    });
    await expect(dns.resolveZone(ZONE_ID)).resolves.toEqual({
      id: ZONE_ID,
      name: "example.com",
    });
    await expect(dns.resolveZone("paused.example")).rejects.toThrow(
      /No active Cloudflare zone found/,
    );
    await expect(dns.resolveZone("11112222333344445555666677778888")).rejects.toThrow(
      /is not active \(pending\)/,
    );
    expect(fake.requests.every((request) => request.auth === `Bearer ${TOKEN}`)).toBe(true);
  });

  it("creates DNS-only validation CNAMEs with normalized names and values", async () => {
    const fake = fakeCloudflare();
    const dns = new CloudflareDns(TOKEN, fake.fetchImpl);

    await dns.ensureValidationRecords(ZONE_ID, [
      { name: "_ABC.Example.com.", value: "_XYZ.ACM-VALIDATIONS.AWS." },
    ]);

    expect(fake.records).toEqual([
      {
        id: "rec-1",
        type: "CNAME",
        name: "_abc.example.com",
        content: "_xyz.acm-validations.aws",
        proxied: false,
        ttl: 1,
      },
    ]);
    expect(fake.requests.at(-1)).toMatchObject({
      method: "POST",
      body: {
        type: "CNAME",
        name: "_abc.example.com",
        content: "_xyz.acm-validations.aws",
        proxied: false,
        ttl: 1,
      },
    });
  });

  it("fails clearly when an ACM validation host has a conflicting A record", async () => {
    const fake = fakeCloudflare({
      records: [
        {
          id: "a-1",
          type: "A",
          name: "_abc.example.com",
          content: "192.0.2.1",
          proxied: false,
          ttl: 1,
        },
      ],
    });
    const dns = new CloudflareDns(TOKEN, fake.fetchImpl);

    await expect(
      dns.ensureValidationRecords(ZONE_ID, [
        { name: "_abc.example.com", value: "_xyz.acm-validations.aws" },
      ]),
    ).rejects.toThrow(/conflicting A record/);
    expect(fake.requests.some((request) => request.method !== "GET")).toBe(false);
  });

  it("updates existing proxied or outdated CNAMEs in place", async () => {
    const fake = fakeCloudflare({
      records: [
        {
          id: "rec-9",
          type: "CNAME",
          name: "example.com",
          content: "old.cloudfront.net",
          proxied: true,
          ttl: 1,
        },
      ],
    });
    const dns = new CloudflareDns(TOKEN, fake.fetchImpl);

    await dns.ensureSiteRecords(ZONE_ID, ["example.com"], "new.cloudfront.net");

    expect(fake.requests.map((request) => request.method)).toEqual(["GET", "PUT"]);
    expect(fake.records).toEqual([
      {
        id: "rec-9",
        type: "CNAME",
        name: "example.com",
        content: "new.cloudfront.net",
        proxied: false,
        ttl: 1,
      },
    ]);
  });

  it("is idempotent when the DNS-only CNAME already matches", async () => {
    const fake = fakeCloudflare({
      records: [
        {
          id: "rec-1",
          type: "CNAME",
          name: "api.example.com",
          content: "target.execute-api.us-east-1.amazonaws.com",
          proxied: false,
          ttl: 1,
        },
      ],
    });
    const dns = new CloudflareDns(TOKEN, fake.fetchImpl);

    await dns.ensureSiteRecords(
      ZONE_ID,
      ["api.example.com"],
      "target.execute-api.us-east-1.amazonaws.com",
    );
    expect(fake.requests.map((request) => request.method)).toEqual(["GET"]);
  });

  it("replaces conflicting A/AAAA/CNAME records on managed hosts but leaves TXT/MX records", async () => {
    const fake = fakeCloudflare({
      records: [
        { id: "a-1", type: "A", name: "example.com", content: "192.0.2.1", proxied: false, ttl: 1 },
        {
          id: "aaaa-1",
          type: "AAAA",
          name: "example.com",
          content: "2001:db8::1",
          proxied: false,
          ttl: 1,
        },
        {
          id: "txt-1",
          type: "TXT",
          name: "example.com",
          content: "v=spf1",
          proxied: false,
          ttl: 1,
        },
      ],
    });
    const dns = new CloudflareDns(TOKEN, fake.fetchImpl);

    await dns.ensureSiteRecords(ZONE_ID, ["example.com", "www.example.com"], "dist.cloudfront.net");

    expect(fake.requests.filter((request) => request.method === "DELETE")).toHaveLength(2);
    expect(fake.records.filter((record) => record.type === "TXT")).toHaveLength(1);
    expect(
      fake.records.filter((record) => record.type === "CNAME").map((record) => record.name),
    ).toEqual(["example.com", "www.example.com"]);
  });

  it("redacts the API token from network and API errors", async () => {
    const network = new CloudflareDns(TOKEN, async () => {
      throw new Error(`connection failed with bearer ${TOKEN}`);
    });
    await expect(network.resolveZone("example.com")).rejects.toThrow(/connection failed/);
    try {
      await network.resolveZone("example.com");
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain("[REDACTED]");
      expect(message).not.toContain(TOKEN);
    }

    const api = new CloudflareDns(TOKEN, async () =>
      jsonResponse(null, false, [{ code: 10000, message: `bad token ${TOKEN}` }]),
    );
    try {
      await api.resolveZone("example.com");
      expect.unreachable("expected error");
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain("10000: bad token [REDACTED]");
      expect(message).not.toContain(TOKEN);
    }
  });
});
