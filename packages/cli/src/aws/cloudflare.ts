import type { DnsValidationRecord } from "./acm.ts";

const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4";

const ZONE_ID_PATTERN = /^[a-f0-9]{32}$/i;
const ZONE_NAME_PATTERN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

const ENV_TOKEN = "CLOUDFLARE_API_TOKEN";

export interface CloudflareZone {
  id: string;
  name: string;
}

export interface CloudflareDnsClient {
  resolveZone(zone: string): Promise<CloudflareZone>;
  ensureValidationRecords(zoneId: string, records: DnsValidationRecord[]): Promise<void>;
  ensureSiteRecords(zoneId: string, hostnames: string[], target: string): Promise<void>;
}

interface CloudflareEnvelope<T> {
  success: boolean;
  result: T;
  errors?: Array<{ code?: number; message?: string }>;
}

interface CloudflareDnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  proxied: boolean;
  ttl: number;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function isValidCloudflareZone(value: string): boolean {
  return ZONE_ID_PATTERN.test(value) || ZONE_NAME_PATTERN.test(value);
}

/** Reads and validates the Cloudflare API token from the environment only. */
export function resolveCloudflareToken(
  env: Record<string, string | undefined> = process.env,
): string {
  const token = env[ENV_TOKEN]?.trim();
  if (!token) {
    throw new Error(
      `${ENV_TOKEN} is required when a Cloudflare zone is configured. Create a token with Zone:Read and DNS:Edit for the zone.`,
    );
  }
  return token;
}

export function isCloudflareZoneId(value: string): boolean {
  return ZONE_ID_PATTERN.test(value);
}

/** Hostnames that the deploy manages in the DNS provider, including the admin www sibling. */
export function managedCloudflareHostnames(domains: {
  adminDomain?: string;
  apiDomain?: string;
}): string[] {
  const hostnames: string[] = [];
  if (domains.adminDomain) {
    const admin = domains.adminDomain.toLowerCase();
    hostnames.push(admin);
    const www = /^www\.(.+)$/.exec(admin);
    if (www?.[1]) {
      hostnames.push(www[1]);
    } else if (admin.split(".").length === 2) {
      hostnames.push(`www.${admin}`);
    }
  }
  if (domains.apiDomain) {
    hostnames.push(domains.apiDomain.toLowerCase());
  }
  return hostnames;
}

export function hostnameInCloudflareZone(hostname: string, zoneName: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  const zone = zoneName.toLowerCase().replace(/\.$/, "");
  return host === zone || host.endsWith(`.${zone}`);
}

/** Fails before provisioning when any managed admin/API host is outside the Cloudflare zone. */
export function assertHostnamesInCloudflareZone(
  hostnames: readonly string[],
  zoneName: string,
): void {
  const outside = hostnames.filter((hostname) => !hostnameInCloudflareZone(hostname, zoneName));
  if (outside.length > 0) {
    throw new Error(
      `Cloudflare zone "${zoneName}" does not cover ${outside.join(", ")}. Configure a Cloudflare zone that contains every admin and API domain.`,
    );
  }
}

function normalizeName(value: string): string {
  return value.trim().replace(/\.$/, "").toLowerCase();
}

/**
 * Minimal Cloudflare DNS client for the CLI. Reads the API token from CLOUDFLARE_API_TOKEN only and
 * supports zone lookup plus DNS-only CNAME upserts (ACM validation and admin/API alias records).
 */
export class CloudflareDns implements CloudflareDnsClient {
  private readonly token: string;
  private readonly fetchImpl: FetchLike;
  private readonly apiBase: string;

  constructor(
    token: string | undefined = resolveCloudflareToken(),
    fetchImpl: FetchLike = fetch,
    apiBase = CLOUDFLARE_API,
  ) {
    if (!token) {
      throw new Error(
        `${ENV_TOKEN} is required when a Cloudflare zone is configured. Create a token with Zone:Read and DNS:Edit for the zone.`,
      );
    }
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.apiBase = apiBase;
  }

  private redact(message: string): string {
    return this.token ? message.split(this.token).join("[REDACTED]") : message;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.apiBase}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(this.redact(`Cloudflare ${method} ${path} failed: ${message}`));
    }

    let payload: CloudflareEnvelope<T> | undefined;
    try {
      payload = (await response.json()) as CloudflareEnvelope<T>;
    } catch {
      payload = undefined;
    }
    if (!response.ok || !payload?.success) {
      const details =
        payload?.errors
          ?.map((error) => `${error.code ?? "error"}: ${error.message ?? "unknown error"}`)
          .join("; ") ?? `HTTP ${response.status}`;
      throw new Error(this.redact(`Cloudflare ${method} ${path} failed: ${details}`));
    }
    return payload.result;
  }

  async resolveZone(zone: string): Promise<CloudflareZone> {
    const input = zone.trim();
    if (ZONE_ID_PATTERN.test(input)) {
      const result = await this.request<{ id: string; name: string; status?: string }>(
        "GET",
        `/zones/${encodeURIComponent(input)}`,
      );
      if (!result?.id || !result.name) {
        throw new Error(`Could not resolve Cloudflare zone "${input}"`);
      }
      if (result.status && result.status !== "active") {
        throw new Error(`Cloudflare zone "${result.name}" is not active (${result.status})`);
      }
      return { id: result.id, name: normalizeName(result.name) };
    }

    const results = await this.request<Array<{ id: string; name: string }>>(
      "GET",
      `/zones?name=${encodeURIComponent(input)}&status=active`,
    );
    const found = results.find(
      (candidate) => normalizeName(candidate.name) === normalizeName(input),
    );
    if (!found?.id) {
      throw new Error(`No active Cloudflare zone found for "${input}"`);
    }
    return { id: found.id, name: normalizeName(found.name) };
  }

  private async recordsFor(zoneId: string, name: string): Promise<CloudflareDnsRecord[]> {
    return this.request<CloudflareDnsRecord[]>(
      "GET",
      `/zones/${encodeURIComponent(zoneId)}/dns_records?name=${encodeURIComponent(name)}&per_page=100`,
    );
  }

  private async upsertCname(
    zoneId: string,
    name: string,
    content: string,
    replaceConflicts: boolean,
  ): Promise<void> {
    const host = normalizeName(name);
    const target = normalizeName(content);
    const records = await this.recordsFor(zoneId, host);
    const existingCname = records.find((record) => record.type === "CNAME");

    if (existingCname) {
      if (normalizeName(existingCname.content) === target && existingCname.proxied === false) {
        return;
      }
      const path = `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(existingCname.id)}`;
      await this.request<CloudflareDnsRecord>("PUT", path, {
        type: "CNAME",
        name: host,
        content: target,
        proxied: false,
        ttl: 1,
      });
      return;
    }

    const conflicting = records.filter((record) => ["A", "AAAA", "CNAME"].includes(record.type));
    if (conflicting.length > 0) {
      if (!replaceConflicts) {
        throw new Error(
          `Cannot create CNAME ${host} in Cloudflare: conflicting ${conflicting
            .map((record) => record.type)
            .join("/")} record(s) already exist`,
        );
      }
      for (const record of conflicting) {
        const path = `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(record.id)}`;
        await this.request<CloudflareDnsRecord>("DELETE", path);
      }
    }

    await this.request<CloudflareDnsRecord>(
      "POST",
      `/zones/${encodeURIComponent(zoneId)}/dns_records`,
      { type: "CNAME", name: host, content: target, proxied: false, ttl: 1 },
    );
  }

  async ensureValidationRecords(zoneId: string, records: DnsValidationRecord[]): Promise<void> {
    for (const record of records) {
      await this.upsertCname(zoneId, record.name, record.value, false);
    }
  }

  async ensureSiteRecords(zoneId: string, hostnames: string[], target: string): Promise<void> {
    for (const hostname of hostnames) {
      await this.upsertCname(zoneId, hostname, target, true);
    }
  }
}
