import { resolveAnalyticsConfig } from "../src/lib/analytics.ts";

export const DEFAULT_REGION = "us-east-1";

/**
 * Build/run-time GA4 variable passed to the website Lambda so the layout can resolve the
 * measurement ID consistently in both prerendered and server-rendered responses.
 */
export function analyticsLambdaEnvironment(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const analytics = resolveAnalyticsConfig({ ...env, NODE_ENV: "production" });
  return analytics.measurementId ? { NEXT_PUBLIC_GA_MEASUREMENT_ID: analytics.measurementId } : {};
}

/** Public search-console verification tokens passed to the website Lambda at runtime. */
export function verificationLambdaEnvironment(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const key of [
    "NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION",
    "NEXT_PUBLIC_BING_SITE_VERIFICATION",
  ] as const) {
    const value = env[key]?.trim();
    if (value) {
      variables[key] = value;
    }
  }
  return variables;
}

export interface WebsiteDeployConfig {
  /** Registrable domain / Cloudflare zone, for example `provisionless.dev`. */
  domain: string;
  /** Host that serves the site and receives canonical redirects, for example `provisionless.dev`. */
  canonicalHost: string;
  /** Alternate host that permanently redirects to the canonical host. */
  alternateHost: string;
  /** Public site URL baked into the build as `NEXT_PUBLIC_SITE_URL`. */
  siteUrl: string;
  /** AWS region for Lambda, S3, DynamoDB, and SQS; ACM and CloudFront are always global/us-east-1. */
  region: string;
  /** Expected AWS account id; resolved through STS when omitted. */
  accountId?: string;
  /** Cloudflare API token allowed to edit DNS records in the zone. */
  cloudflareToken?: string;
  /** Cloudflare zone id; looked up from the domain when omitted. */
  cloudflareZoneId?: string;
  dryRun: boolean;
  skipBuild: boolean;
  /** Path to the OpenNext output directory. */
  openNextDir: string;
}

const HOSTNAME_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const AWS_REGION = /^[a-z]{2}(?:-[a-z]+)+-\d+$/;
const AWS_ACCOUNT_ID = /^\d{12}$/;

/** Normalizes a hostname: lowercases it, strips a trailing dot, and rejects URLs, paths, and ports. */
export function normalizeHostname(value: string): string {
  let host = value.trim().toLowerCase();
  if (host.endsWith(".")) {
    host = host.slice(0, -1);
  }
  if (host === "") {
    throw new Error("A domain or host name is required");
  }
  if (host.includes("://") || host.includes("/") || host.includes(":") || host.includes(" ")) {
    throw new Error(`Expected a host name without protocol, path, or port: ${value}`);
  }
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((label) => HOSTNAME_LABEL.test(label))) {
    throw new Error(`Invalid host name: ${value}`);
  }
  return host;
}

/**
 * Derives the alternate host that redirects to the canonical host. `canonicalHost` is either the
 * apex `domain` (alternate `www.<domain>`) or `www.<domain>` (alternate `domain`).
 */
export function deriveAlternateHost(domain: string, canonicalHost: string): string {
  if (canonicalHost === domain) {
    return `www.${domain}`;
  }
  if (canonicalHost === `www.${domain}`) {
    return domain;
  }
  throw new Error(`Canonical host must be "${domain}" or "www.${domain}" for domain "${domain}"`);
}

export function siteUrlFor(canonicalHost: string): string {
  return `https://${canonicalHost}`;
}

export interface ParseDeployArgsOptions {
  env?: Record<string, string | undefined>;
  /** Package root used to resolve `.open-next`. Defaults to the current working directory. */
  packageRoot?: string;
}

const VALUE_FLAGS = new Set([
  "--domain",
  "--canonical-host",
  "--region",
  "--account-id",
  "--cloudflare-zone-id",
]);

export const DEPLOY_HELP = `Usage: npm run deploy:aws --workspace=@provisionless/website -- [options]

Deploys the Provisionless marketing website to AWS with Cloudflare DNS.

Options:
  --domain <host>              Domain and Cloudflare zone (default: $WEBSITE_DOMAIN)
  --canonical-host <host>      Canonical host: <domain> or www.<domain> (default: <domain>)
  --region <region>            AWS region for Lambda/S3/DynamoDB/SQS (default: $AWS_REGION or us-east-1)
  --account-id <id>            Expected AWS account id (default: resolved via STS)
  --cloudflare-zone-id <id>    Cloudflare zone id (default: $CLOUDFLARE_ZONE_ID, else looked up)
  --dry-run                    Print the deployment plan without changing AWS or DNS
  --skip-build                 Use the existing packages/website/.open-next build
  -h, --help                   Show this help

Environment:
  AWS_PROFILE / AWS_REGION     Standard AWS SDK configuration for manual deploys
  CLOUDFLARE_API_TOKEN         Required unless --dry-run: Cloudflare token (Zone Read + DNS Edit)
  WEBSITE_DOMAIN               Default for --domain
  WEBSITE_CANONICAL_HOST       Default for --canonical-host
  NEXT_PUBLIC_SITE_URL         Set automatically when the deploy script builds the site
`;

/**
 * Parses deploy flags with environment fallbacks. The canonical host defaults to the domain and
 * the alternate host is derived from it.
 */
export function parseDeployArgs(
  argv: readonly string[],
  options: ParseDeployArgsOptions = {},
): WebsiteDeployConfig {
  const env = options.env ?? process.env;
  const packageRoot = options.packageRoot ?? process.cwd();
  const values = new Map<string, string>();
  let dryRun = false;
  let skipBuild = false;

  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index] ?? "";
    const equals = raw.indexOf("=");
    const flag = raw.startsWith("--") && equals > 0 ? raw.slice(0, equals) : raw;
    if (flag === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (flag === "--skip-build") {
      skipBuild = true;
      continue;
    }
    if (!VALUE_FLAGS.has(flag)) {
      throw new Error(`Unknown option: ${raw}`);
    }
    const value = equals > 0 && raw.startsWith("--") ? raw.slice(equals + 1) : argv[++index];
    if (value === undefined || value === "") {
      throw new Error(`Missing value for ${flag}`);
    }
    values.set(flag, value);
  }

  const domainInput = values.get("--domain") ?? env.WEBSITE_DOMAIN;
  if (!domainInput) {
    throw new Error("Missing domain: pass --domain <host> or set WEBSITE_DOMAIN");
  }
  const domain = normalizeHostname(domainInput);
  const canonicalInput = values.get("--canonical-host") ?? env.WEBSITE_CANONICAL_HOST ?? domain;
  const canonicalHost = normalizeHostname(canonicalInput);
  const alternateHost = deriveAlternateHost(domain, canonicalHost);

  const region =
    values.get("--region") ?? env.AWS_REGION ?? env.WEBSITE_AWS_REGION ?? DEFAULT_REGION;
  if (!AWS_REGION.test(region)) {
    throw new Error(`Invalid AWS region: ${region}`);
  }

  const accountId = values.get("--account-id") ?? env.WEBSITE_AWS_ACCOUNT_ID;
  if (accountId !== undefined && !AWS_ACCOUNT_ID.test(accountId)) {
    throw new Error(`Invalid AWS account id: ${accountId}`);
  }

  const cloudflareZoneId = values.get("--cloudflare-zone-id") ?? env.CLOUDFLARE_ZONE_ID;
  const cloudflareToken = env.CLOUDFLARE_API_TOKEN;
  if (!dryRun && !cloudflareToken) {
    throw new Error(
      "CLOUDFLARE_API_TOKEN is required to manage DNS records (use --dry-run to preview without it)",
    );
  }

  return {
    domain,
    canonicalHost,
    alternateHost,
    siteUrl: siteUrlFor(canonicalHost),
    region,
    ...(accountId === undefined ? {} : { accountId }),
    ...(cloudflareToken === undefined ? {} : { cloudflareToken }),
    ...(cloudflareZoneId === undefined ? {} : { cloudflareZoneId }),
    dryRun,
    skipBuild,
    openNextDir: `${packageRoot.replace(/\/+$/, "")}/.open-next`,
  };
}
