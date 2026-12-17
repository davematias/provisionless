import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { isValidEmailAddress } from "@provisionless/core";

import { isValidCloudflareZone } from "../aws/cloudflare.ts";
import { DEFAULT_LOG_RETENTION, validateLogRetention } from "../aws/logs.ts";
import { isValidAppPrefix } from "../aws/names.ts";
import type { Logger } from "../util/log.ts";
import { confirm, type Ask } from "../util/prompt.ts";

export const CONFIG_FILE = ".provisionless";

/** Supported API request log levels. */
export type ApiLogLevel = "debug" | "info" | "warn" | "error" | "silent";

export function isValidApiLogLevel(value: string): value is ApiLogLevel {
  return (
    value === "debug" ||
    value === "info" ||
    value === "warn" ||
    value === "error" ||
    value === "silent"
  );
}

export interface ProvisionlessConfig {
  appPrefix: string;
  mediaBucket?: string;
  region?: string;
  adminDomain?: string;
  apiDomain?: string;
  hostedZone?: string;
  cloudflareZone?: string;
  adminCertificateArn?: string;
  apiCertificateArn?: string;
  jwtSecret?: string;
  emailFrom?: string;
  alarmEmail?: string;
  apiLogLevel?: ApiLogLevel;
  logRetention?: number;
  lambdaMemory?: number;
}

export function configPath(repoRoot: string): string {
  return join(repoRoot, CONFIG_FILE);
}

export function loadConfig(repoRoot: string): ProvisionlessConfig | undefined {
  try {
    const contents = readFileSync(configPath(repoRoot), "utf8");
    return JSON.parse(contents) as ProvisionlessConfig;
  } catch (error) {
    if ((error as { code?: string }).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export function saveConfig(repoRoot: string, config: ProvisionlessConfig): void {
  writeFileSync(configPath(repoRoot), `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export function updateConfig(repoRoot: string, patch: Partial<ProvisionlessConfig>): void {
  saveConfig(repoRoot, { ...loadConfig(repoRoot), ...patch } as ProvisionlessConfig);
}

export interface ResolveRegionOptions {
  repoRoot: string;
  region?: string;
  ask: Ask;
  log: Logger;
  persist: boolean;
}

export async function resolveRegion(options: ResolveRegionOptions): Promise<string> {
  const existing = loadConfig(options.repoRoot);

  let region = options.region ?? existing?.region ?? process.env.AWS_REGION;
  if (!region) {
    const answer = (await options.ask("AWS region [us-east-1]: ")).trim();
    region = answer || "us-east-1";
  }

  if (options.persist) {
    updateConfig(options.repoRoot, { region });
  }
  return region;
}

export interface ResolveLogRetentionOptions {
  repoRoot: string;
  retention?: number;
  persist: boolean;
}

/** Resolves the Lambda log retention, defaulting to 30 days and persisting an explicit choice. */
export function resolveLogRetention(options: ResolveLogRetentionOptions): number {
  const existing = loadConfig(options.repoRoot);
  const retention = validateLogRetention(
    options.retention ?? existing?.logRetention ?? DEFAULT_LOG_RETENTION,
  );
  if (options.retention !== undefined && options.persist) {
    updateConfig(options.repoRoot, { logRetention: retention });
  }
  return retention;
}

export interface ResolveLambdaMemoryOptions {
  repoRoot: string;
  memory?: number;
  persist: boolean;
}

/**
 * Resolves an explicit Lambda memory override shared by every deployed function. Without one, each
 * function keeps its own default size.
 */
export function resolveLambdaMemory(options: ResolveLambdaMemoryOptions): number | undefined {
  const existing = loadConfig(options.repoRoot);
  const memory = options.memory ?? existing?.lambdaMemory;
  if (memory === undefined) {
    return undefined;
  }
  if (!Number.isInteger(memory) || memory < 128 || memory > 10240) {
    throw new Error(
      `Invalid Lambda memory "${memory}". Use a whole number of megabytes between 128 and 10240.`,
    );
  }
  if (options.memory !== undefined && options.persist) {
    updateConfig(options.repoRoot, { lambdaMemory: memory });
  }
  return memory;
}

export function resolveJwtSecret(repoRoot: string, persist: boolean): string {
  const existing = loadConfig(repoRoot);
  if (existing?.jwtSecret) {
    return existing.jwtSecret;
  }

  const secret = randomBytes(32).toString("base64url");
  if (persist) {
    updateConfig(repoRoot, { jwtSecret: secret });
  }
  return secret;
}

export interface DomainConfig {
  adminDomain?: string;
  apiDomain?: string;
  hostedZone?: string;
  cloudflareZone?: string;
}

export function isValidDomain(domain: string): boolean {
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain);
}

function validateDomains(config: DomainConfig): void {
  const entries = [
    ["admin domain", config.adminDomain],
    ["api domain", config.apiDomain],
  ] as const;

  for (const [label, value] of entries) {
    if (value !== undefined && !isValidDomain(value)) {
      throw new Error(`Invalid ${label} "${value}".`);
    }
  }
  if (config.cloudflareZone !== undefined && !isValidCloudflareZone(config.cloudflareZone.trim())) {
    throw new Error(
      `Invalid Cloudflare zone "${config.cloudflareZone}". Use a zone name or a 32-character zone id.`,
    );
  }
  if (config.hostedZone !== undefined && config.cloudflareZone !== undefined) {
    throw new Error(
      "Cannot combine --hosted-zone with --cloudflare-zone. Choose one DNS provider.",
    );
  }
}

export interface ResolveDomainsOptions {
  repoRoot: string;
  adminDomain?: string;
  apiDomain?: string;
  hostedZone?: string;
  cloudflareZone?: string;
  noDomains?: boolean;
  ask: Ask;
  log: Logger;
  persist: boolean;
}

export async function resolveDomains(options: ResolveDomainsOptions): Promise<DomainConfig> {
  if (options.noDomains) {
    if (
      options.adminDomain !== undefined ||
      options.apiDomain !== undefined ||
      options.hostedZone !== undefined ||
      options.cloudflareZone !== undefined
    ) {
      throw new Error(
        "Cannot combine --no-domains with --admin-domain, --api-domain, --hosted-zone, or --cloudflare-zone.",
      );
    }
    options.log("skipping custom domain configuration");
    return {};
  }

  if (options.hostedZone !== undefined && options.cloudflareZone !== undefined) {
    throw new Error(
      "Cannot combine --hosted-zone with --cloudflare-zone. Choose one DNS provider.",
    );
  }

  const existing = loadConfig(options.repoRoot);
  const hasFlag =
    options.adminDomain !== undefined ||
    options.apiDomain !== undefined ||
    options.hostedZone !== undefined ||
    options.cloudflareZone !== undefined;

  if (hasFlag) {
    const config: DomainConfig = {
      adminDomain: options.adminDomain ?? existing?.adminDomain,
      apiDomain: options.apiDomain ?? existing?.apiDomain,
      // Passing one provider flag switches providers and clears any previously saved other provider.
      hostedZone:
        options.hostedZone !== undefined
          ? options.hostedZone
          : options.cloudflareZone !== undefined
            ? undefined
            : existing?.hostedZone,
      cloudflareZone:
        options.cloudflareZone !== undefined
          ? options.cloudflareZone.trim()
          : options.hostedZone !== undefined
            ? undefined
            : existing?.cloudflareZone,
    };
    validateDomains(config);
    if (options.persist) {
      updateConfig(options.repoRoot, {
        adminDomain: config.adminDomain,
        apiDomain: config.apiDomain,
        hostedZone: config.hostedZone,
        cloudflareZone: config.cloudflareZone,
      });
    }
    return config;
  }

  if (existing?.adminDomain || existing?.apiDomain) {
    const summary = [
      existing.adminDomain ? `admin ${existing.adminDomain}` : undefined,
      existing.apiDomain ? `api ${existing.apiDomain}` : undefined,
    ]
      .filter((part): part is string => part !== undefined)
      .join(", ");
    const reuse = await confirm(options.ask, `Reuse saved domains (${summary})?`, true);
    if (reuse) {
      const config: DomainConfig = {
        adminDomain: existing.adminDomain,
        apiDomain: existing.apiDomain,
        hostedZone: existing.hostedZone,
        cloudflareZone: existing.cloudflareZone,
      };
      validateDomains(config);
      return config;
    }
  }

  const adminAnswer = (await options.ask("Admin domain (blank for none): ")).trim();
  const apiAnswer = (await options.ask("API domain (blank for none): ")).trim();
  const zoneAnswer = (await options.ask("Route 53 hosted zone id or name (optional): ")).trim();
  const cloudflareAnswer = (await options.ask("Cloudflare zone id or name (optional): ")).trim();

  if (zoneAnswer && cloudflareAnswer) {
    throw new Error("Configure either a Route 53 hosted zone or a Cloudflare zone, not both.");
  }

  const config: DomainConfig = {
    adminDomain: adminAnswer || undefined,
    apiDomain: apiAnswer || undefined,
    hostedZone: zoneAnswer || undefined,
    cloudflareZone: cloudflareAnswer || undefined,
  };
  validateDomains(config);

  if (options.persist) {
    updateConfig(options.repoRoot, {
      adminDomain: config.adminDomain,
      apiDomain: config.apiDomain,
      hostedZone: config.hostedZone,
      cloudflareZone: config.cloudflareZone,
    });
    options.log(`saved domain settings to ${CONFIG_FILE}`);
  }
  return config;
}

export interface ResolveAppPrefixOptions {
  repoRoot: string;
  prefix?: string;
  ask: Ask;
  log: Logger;
  persist: boolean;
}

export async function resolveAppPrefix(options: ResolveAppPrefixOptions): Promise<string> {
  const existing = loadConfig(options.repoRoot);

  if (options.prefix) {
    if (!isValidAppPrefix(options.prefix)) {
      throw new Error(
        `Invalid app prefix "${options.prefix}". Use lowercase letters, numbers, and hyphens.`,
      );
    }
    if (options.persist) {
      saveConfig(options.repoRoot, { ...existing, appPrefix: options.prefix });
    }
    return options.prefix;
  }

  if (existing?.appPrefix) {
    const reuse = await confirm(
      options.ask,
      `Reuse saved app prefix "${existing.appPrefix}"?`,
      true,
    );
    if (reuse) {
      return existing.appPrefix;
    }
  }

  const answer = (await options.ask("App prefix (lowercase letters, numbers, hyphens): ")).trim();
  if (!isValidAppPrefix(answer)) {
    throw new Error(`Invalid app prefix "${answer}". Use lowercase letters, numbers, and hyphens.`);
  }

  if (options.persist) {
    saveConfig(options.repoRoot, { ...existing, appPrefix: answer });
    options.log(`saved app prefix to ${CONFIG_FILE}`);
  }
  return answer;
}

export interface ResolveAlarmEmailOptions {
  repoRoot: string;
  alarmEmail?: string;
  log: Logger;
  persist: boolean;
}

/** Resolves the optional email address subscribed to the deployment's alarm topic. */
export function resolveAlarmEmail(options: ResolveAlarmEmailOptions): string | undefined {
  const existing = loadConfig(options.repoRoot);
  const value = (options.alarmEmail ?? existing?.alarmEmail)?.trim();

  if (!value) {
    options.log(
      "no alarm email configured: alarms will publish to the deployment topic without an email subscriber",
    );
    return undefined;
  }
  if (!isValidEmailAddress(value)) {
    throw new Error(`Invalid alarm email "${value}". Use an email address.`);
  }

  if (options.alarmEmail !== undefined && options.persist) {
    updateConfig(options.repoRoot, { alarmEmail: value });
  }
  return value;
}

export interface ResolveApiLogLevelOptions {
  repoRoot: string;
  logLevel?: string;
  persist: boolean;
}

/** Resolves the API request log level, defaulting to info. */
export function resolveApiLogLevel(options: ResolveApiLogLevelOptions): ApiLogLevel {
  const existing = loadConfig(options.repoRoot);
  const value = options.logLevel ?? existing?.apiLogLevel ?? "info";
  if (!isValidApiLogLevel(value)) {
    throw new Error(`Invalid API log level "${value}". Use debug, info, warn, error, or silent.`);
  }
  if (options.logLevel !== undefined && options.persist) {
    updateConfig(options.repoRoot, { apiLogLevel: value });
  }
  return value;
}

export interface ResolveEmailFromOptions {
  repoRoot: string;
  emailFrom?: string;
  log: Logger;
  persist: boolean;
}

/**
 * Resolves the SES sender address. There is no prompt: an empty result means reset emails are
 * disabled and the API logs the reset link instead.
 */
export function resolveEmailFrom(options: ResolveEmailFromOptions): string | undefined {
  const existing = loadConfig(options.repoRoot);
  const value = (options.emailFrom ?? existing?.emailFrom)?.trim();

  if (!value) {
    options.log("no email sender configured: password reset links will be logged by the API");
    return undefined;
  }
  if (!isValidEmailAddress(value)) {
    throw new Error(`Invalid email sender "${value}". Use an email address.`);
  }

  if (options.emailFrom !== undefined && options.persist) {
    updateConfig(options.repoRoot, { emailFrom: value });
  }
  return value;
}
