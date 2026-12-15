import { describe, expect, it } from "vitest";

import { CloudflareDns, validationDnsRecord, type CloudflareDnsRecord } from "./cloudflare.ts";

interface RecordedRequest {
  method: string;
  url: string;
  body?: unknown;
}

function jsonResponse(result: unknown, success = true): Response {
  return new Response(JSON.stringify({ success, result, errors: [] }), {
    status: success ? 200 : 400,
    headers: { "content-type": "application/json" },
  });
}

function fakeCloudflare(initial: CloudflareDnsRecord[] = []) {
  const records = [...initial];
  const requests: RecordedRequest[] = [];
  let nextId = 1;

  const fetchImpl = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    const method = init?.method ?? "GET";
    const body = init?.body
      ? (JSON.parse(String(init.body)) as Record<string, unknown>)
      : undefined;
    requests.push({ method, url: input, ...(body === undefined ? {} : { body }) });
    const path = url.pathname;

    if (method === "GET" && path === "/client/v4/zones") {
      const name = url.searchParams.get("name");
      return jsonResponse(
        name === "provisionless.dev" ? [{ id: "zone-1", name: "provisionless.dev" }] : [],
      );
    }
    if (method === "GET" && path.endsWith("/dns_records")) {
      const name = url.searchParams.get("name");
      return jsonResponse(records.filter((record) => record.name === name));
    }
    if (method === "POST" && path.endsWith("/dns_records")) {
      const created: CloudflareDnsRecord = {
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
      if (index < 0) {
        return jsonResponse(null, false);
      }
      if (method === "DELETE") {
        records.splice(index, 1);
        return jsonResponse({ id });
      }
      const updated: CloudflareDnsRecord = {
        ...(records[index] as CloudflareDnsRecord),
        type: String(body?.type),
        name: String(body?.name),
        content: String(body?.content),
        proxied: Boolean(body?.proxied),
        ttl: Number(body?.ttl),
      };
      records[index] = updated;
      return jsonResponse(updated);
    }
    return jsonResponse(null, false);
  };

  return { fetchImpl, requests, records };
}

describe("validationDnsRecord", () => {
  it("strips trailing dots and lowercases ACM validation fields", () => {
    expect(
      validationDnsRecord({
        name: "_ABC.Provisionless.dev.",
        value: "_XYZ.ACM-VALIDATIONS.AWS.",
      }),
    ).toEqual({
      name: "_abc.provisionless.dev",
      content: "_xyz.acm-validations.aws",
    });
  });
});

describe("CloudflareDns", () => {
  it("finds the active zone id by domain and fails clearly when missing", async () => {
    const fake = fakeCloudflare();
    const dns = new CloudflareDns("token", fake.fetchImpl);
    await expect(dns.findZoneId("provisionless.dev")).resolves.toBe("zone-1");
    await expect(dns.findZoneId("example.com")).rejects.toThrow(/No active Cloudflare zone/);
  });

  it("creates a DNS-only CNAME record with automatic TTL", async () => {
    const fake = fakeCloudflare();
    const dns = new CloudflareDns("token", fake.fetchImpl);
    await dns.upsertCname("zone-1", "www.provisionless.dev", "d123.cloudfront.net");

    expect(fake.requests.at(-1)).toMatchObject({
      method: "POST",
      body: {
        type: "CNAME",
        name: "www.provisionless.dev",
        content: "d123.cloudfront.net",
        proxied: false,
        ttl: 1,
      },
    });
    expect(fake.records).toHaveLength(1);
  });

  it("updates an existing proxied or outdated CNAME instead of creating a duplicate", async () => {
    const fake = fakeCloudflare([
      {
        id: "rec-9",
        type: "CNAME",
        name: "provisionless.dev",
        content: "old.cloudfront.net",
        proxied: true,
        ttl: 1,
      },
    ]);
    const dns = new CloudflareDns("token", fake.fetchImpl);
    await dns.upsertCname("zone-1", "provisionless.dev", "new.cloudfront.net");

    expect(fake.requests.map((request) => request.method)).toEqual(["GET", "PUT"]);
    expect(fake.records).toEqual([
      {
        id: "rec-9",
        type: "CNAME",
        name: "provisionless.dev",
        content: "new.cloudfront.net",
        proxied: false,
        ttl: 1,
      },
    ]);
  });

  it("does nothing when the CNAME already points at the target with proxying off", async () => {
    const fake = fakeCloudflare([
      {
        id: "rec-1",
        type: "CNAME",
        name: "provisionless.dev",
        content: "d123.cloudfront.net",
        proxied: false,
        ttl: 1,
      },
    ]);
    const dns = new CloudflareDns("token", fake.fetchImpl);
    await dns.upsertCname("zone-1", "provisionless.dev", "d123.cloudfront.net");

    expect(fake.requests.map((request) => request.method)).toEqual(["GET"]);
  });

  it("replaces conflicting A/AAAA records only when replaceConflicts is enabled", async () => {
    const initial: CloudflareDnsRecord[] = [
      {
        id: "a-1",
        type: "A",
        name: "provisionless.dev",
        content: "1.2.3.4",
        proxied: false,
        ttl: 1,
      },
      {
        id: "aaaa-1",
        type: "AAAA",
        name: "provisionless.dev",
        content: "::1",
        proxied: false,
        ttl: 1,
      },
    ];
    const strict = fakeCloudflare(initial);
    await expect(
      new CloudflareDns("token", strict.fetchImpl).upsertCname(
        "zone-1",
        "provisionless.dev",
        "d123.cloudfront.net",
      ),
    ).rejects.toThrow(/conflicting A\/AAAA/);

    const replacing = fakeCloudflare(initial);
    await new CloudflareDns("token", replacing.fetchImpl).upsertCname(
      "zone-1",
      "provisionless.dev",
      "d123.cloudfront.net",
      { replaceConflicts: true },
    );
    expect(replacing.requests.map((request) => request.method)).toEqual([
      "GET",
      "DELETE",
      "DELETE",
      "POST",
    ]);
    expect(replacing.records).toEqual([
      {
        id: "rec-1",
        type: "CNAME",
        name: "provisionless.dev",
        content: "d123.cloudfront.net",
        proxied: false,
        ttl: 1,
      },
    ]);
  });

  it("writes ACM validation CNAMEs and all site records to CloudFront", async () => {
    const fake = fakeCloudflare();
    const dns = new CloudflareDns("token", fake.fetchImpl);
    await dns.ensureValidationRecords("zone-1", [
      { name: "_abc.provisionless.dev.", value: "_xyz.acm-validations.aws." },
    ]);
    await dns.ensureSiteRecords(
      "zone-1",
      ["provisionless.dev", "www.provisionless.dev"],
      "d123.cloudfront.net",
    );

    expect(fake.requests.filter((request) => request.method === "POST")).toHaveLength(3);
    expect(fake.records.map((record) => [record.name, record.content])).toEqual([
      ["_abc.provisionless.dev", "_xyz.acm-validations.aws"],
      ["provisionless.dev", "d123.cloudfront.net"],
      ["www.provisionless.dev", "d123.cloudfront.net"],
    ]);
  });

  it("surfaces Cloudflare API errors with their message", async () => {
    const dns = new CloudflareDns(
      "token",
      async () =>
        new Response(
          JSON.stringify({
            success: false,
            errors: [{ code: 9109, message: "Invalid access token" }],
          }),
          { status: 403 },
        ),
    );
    await expect(dns.findZoneId("provisionless.dev")).rejects.toThrow(/Invalid access token/);
  });
});
