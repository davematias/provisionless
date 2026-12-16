import { fileURLToPath } from "node:url";

import { resolveAnalyticsConfig } from "../src/lib/analytics.ts";
import { deriveAlternateHost, normalizeHostname, siteUrlFor } from "./config.ts";
import { sleep } from "./resources.ts";
import { verifyWebsite, type VerifyResult } from "./verify.ts";

export const VERIFY_HELP = `Usage: npm run verify:aws --workspace=@provisionless/website -- [options]

Verifies the live website over HTTPS: /, /docs, a sample docs page, /api/search, security
headers, and the redirect from the alternate host to the canonical host.

Options:
  --domain <host>          Domain used to derive the alternate host (default: $WEBSITE_DOMAIN)
  --canonical-host <host>  Canonical host, for example provisionless.dev (default: $WEBSITE_CANONICAL_HOST)
  --url <url>              Check this base URL instead of https://<canonical-host>; skips the
                           alternate-host redirect unless --domain and --canonical-host are also set
  --fetch-url <url>        Send HTTP requests to this base URL while still expecting canonical,
                           sitemap, and redirect URLs for the configured domain (e.g. a local
                           production server)
  --wait-seconds <seconds> Retry failing checks for up to this many seconds (default: 0)
  -h, --help               Show this help
`;

export interface VerifyCliOptions {
  url?: string;
  fetchUrl?: string;
  domain?: string;
  canonicalHost?: string;
  waitSeconds: number;
}

function parseVerifyArgs(
  argv: readonly string[],
  env: Record<string, string | undefined>,
): VerifyCliOptions {
  const values = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index] ?? "";
    const equals = raw.indexOf("=");
    const flag = raw.startsWith("--") && equals > 0 ? raw.slice(0, equals) : raw;
    if (
      !["--url", "--fetch-url", "--domain", "--canonical-host", "--wait-seconds"].includes(flag)
    ) {
      throw new Error(`Unknown option: ${raw}`);
    }
    const value = equals > 0 && raw.startsWith("--") ? raw.slice(equals + 1) : argv[++index];
    if (value === undefined || value === "") {
      throw new Error(`Missing value for ${flag}`);
    }
    values.set(flag, value);
  }
  const waitValue = values.get("--wait-seconds") ?? "0";
  const waitSeconds = Number(waitValue);
  if (!Number.isFinite(waitSeconds) || waitSeconds < 0) {
    throw new Error(`Invalid --wait-seconds value: ${waitValue}`);
  }
  return {
    ...(values.get("--url") === undefined ? {} : { url: values.get("--url") }),
    ...(values.get("--fetch-url") === undefined ? {} : { fetchUrl: values.get("--fetch-url") }),
    ...(values.get("--domain") === undefined
      ? { domain: env.WEBSITE_DOMAIN }
      : { domain: values.get("--domain") }),
    ...(values.get("--canonical-host") === undefined
      ? { canonicalHost: env.WEBSITE_CANONICAL_HOST }
      : { canonicalHost: values.get("--canonical-host") }),
    waitSeconds,
  };
}

export function resolveVerifyTargets(options: VerifyCliOptions): {
  canonicalUrl: string;
  alternateUrl?: string;
} {
  const rawDomain = options.domain;
  const rawCanonical = options.canonicalHost ?? rawDomain;
  if (!rawCanonical) {
    if (!options.url) {
      throw new Error(
        "Provide --canonical-host / WEBSITE_CANONICAL_HOST, or --url to check a specific URL",
      );
    }
    return { canonicalUrl: options.url.replace(/\/+$/, "") };
  }
  const canonicalHost = normalizeHostname(rawCanonical);
  const canonicalUrl = options.url ? options.url.replace(/\/+$/, "") : siteUrlFor(canonicalHost);
  if (!rawDomain) {
    return { canonicalUrl };
  }
  const domain = normalizeHostname(rawDomain);
  const alternateHost = deriveAlternateHost(domain, canonicalHost);
  return { canonicalUrl, alternateUrl: `https://${alternateHost}` };
}

export async function runVerifyCli(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = sleep,
): Promise<number> {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(VERIFY_HELP);
    return 0;
  }
  try {
    const options = parseVerifyArgs(argv, env);
    const targets = resolveVerifyTargets(options);
    const deadline = Date.now() + options.waitSeconds * 1000;
    // Verification targets a deployed production site: expect the GA4 CSP whenever a valid
    // measurement ID is present in the environment, regardless of the verifier's own NODE_ENV.
    const analytics = resolveAnalyticsConfig({ ...env, NODE_ENV: "production" }).enabled;
    const fetchBaseUrl = options.fetchUrl?.replace(/\/+$/, "");
    let result: VerifyResult;
    for (;;) {
      result = await verifyWebsite({
        ...targets,
        fetchImpl,
        analytics,
        ...(fetchBaseUrl ? { fetchBaseUrl } : {}),
      });
      if (result.ok || Date.now() >= deadline) {
        break;
      }
      await wait(5000);
    }
    for (const check of result.checks) {
      process.stdout.write(
        `${check.ok ? "ok" : "FAIL"}  ${check.name}${check.detail ? ` — ${check.detail}` : ""}\n`,
      );
    }
    if (!result.ok) {
      process.stderr.write(`[website] verification failed for ${targets.canonicalUrl}\n`);
      return 1;
    }
    process.stdout.write(`[website] verified ${targets.canonicalUrl}\n`);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[website] ${message}\n`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  runVerifyCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
