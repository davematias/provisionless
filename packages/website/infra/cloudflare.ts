const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4";

export interface CloudflareDnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  proxied: boolean;
  ttl: number;
}

interface CloudflareEnvelope<T> {
  success: boolean;
  result: T;
  errors?: Array<{ code?: number; message?: string }>;
}

export interface ValidationRecord {
  name: string;
  value: string;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function trimDnsTarget(value: string): string {
  return value.trim().replace(/\.$/, "").toLowerCase();
}

/** Normalizes an ACM validation record into the host name and CNAME target Cloudflare expects. */
export function validationDnsRecord(record: ValidationRecord): { name: string; content: string } {
  return { name: trimDnsTarget(record.name), content: trimDnsTarget(record.value) };
}

/**
 * Minimal Cloudflare DNS client for the website deploy. Uses only Zone Read and DNS Edit so the
 * token cannot touch other Cloudflare resources.
 */
export class CloudflareDns {
  private readonly token: string;
  private readonly fetchImpl: FetchLike;
  private readonly apiBase: string;

  constructor(token: string, fetchImpl: FetchLike = fetch, apiBase = CLOUDFLARE_API) {
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.apiBase = apiBase;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.fetchImpl(`${this.apiBase}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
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
      throw new Error(`Cloudflare ${method} ${path} failed: ${details}`);
    }
    return payload.result;
  }

  async findZoneId(domain: string): Promise<string> {
    const zones = await this.request<Array<{ id: string; name: string }>>(
      "GET",
      `/zones?name=${encodeURIComponent(domain)}&status=active`,
    );
    const zone = zones.find((candidate) => candidate.name.toLowerCase() === domain.toLowerCase());
    if (!zone) {
      throw new Error(`No active Cloudflare zone found for ${domain}`);
    }
    return zone.id;
  }

  private async recordsFor(zoneId: string, name: string): Promise<CloudflareDnsRecord[]> {
    return this.request<CloudflareDnsRecord[]>(
      "GET",
      `/zones/${encodeURIComponent(zoneId)}/dns_records?name=${encodeURIComponent(name)}&per_page=100`,
    );
  }

  /**
   * Creates or updates a DNS-only CNAME record. When `replaceConflicts` is set, conflicting
   * A/AAAA/CNAME records on the same host are removed first so the record can be created.
   */
  async upsertCname(
    zoneId: string,
    name: string,
    content: string,
    options: { replaceConflicts?: boolean } = {},
  ): Promise<void> {
    const host = trimDnsTarget(name);
    const target = trimDnsTarget(content);
    const records = await this.recordsFor(zoneId, host);
    const existingCname = records.find((record) => record.type === "CNAME");

    if (existingCname) {
      if (existingCname.content === target && existingCname.proxied === false) {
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
    } else {
      if (options.replaceConflicts !== true) {
        const conflicting = records.filter((record) =>
          ["A", "AAAA", "CNAME"].includes(record.type),
        );
        if (conflicting.length > 0) {
          throw new Error(
            `Cannot create CNAME ${host}: conflicting ${conflicting
              .map((record) => record.type)
              .join("/")} record(s) already exist`,
          );
        }
      } else {
        for (const record of records) {
          if (!["A", "AAAA", "CNAME"].includes(record.type)) {
            continue;
          }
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
  }

  /** Writes ACM DNS validation CNAME records. */
  async ensureValidationRecords(zoneId: string, records: ValidationRecord[]): Promise<void> {
    for (const record of records) {
      const normalized = validationDnsRecord(record);
      await this.upsertCname(zoneId, normalized.name, normalized.content);
    }
  }

  /**
   * Points the canonical and alternate hosts at the CloudFront distribution. Existing A/AAAA
   * records on those hosts are replaced; proxying stays off so CloudFront handles TLS and redirects.
   */
  async ensureSiteRecords(
    zoneId: string,
    hostnames: string[],
    distributionDomain: string,
  ): Promise<void> {
    for (const hostname of hostnames) {
      await this.upsertCname(zoneId, hostname, distributionDomain, { replaceConflicts: true });
    }
  }
}
