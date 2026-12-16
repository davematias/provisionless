import { describe, expect, it } from "vitest";

import {
  DEFAULT_REGION,
  analyticsLambdaEnvironment,
  deriveAlternateHost,
  normalizeHostname,
  parseDeployArgs,
  verificationLambdaEnvironment,
} from "./config.ts";

describe("normalizeHostname", () => {
  it("lowercases and removes a trailing dot", () => {
    expect(normalizeHostname("Provisionless.DEV.")).toBe("provisionless.dev");
  });

  it("rejects URLs, paths, ports, and invalid labels", () => {
    expect(() => normalizeHostname("https://provisionless.dev")).toThrow(/without protocol/);
    expect(() => normalizeHostname("provisionless.dev/path")).toThrow(/without protocol/);
    expect(() => normalizeHostname("provisionless.dev:443")).toThrow(/without protocol/);
    expect(() => normalizeHostname("bad_label.dev")).toThrow(/Invalid host name/);
    expect(() => normalizeHostname("localhost")).toThrow(/Invalid host name/);
    expect(() => normalizeHostname("")).toThrow(/required/);
  });
});

describe("deriveAlternateHost", () => {
  it("derives www for an apex canonical host and the apex for www", () => {
    expect(deriveAlternateHost("provisionless.dev", "provisionless.dev")).toBe(
      "www.provisionless.dev",
    );
    expect(deriveAlternateHost("provisionless.dev", "www.provisionless.dev")).toBe(
      "provisionless.dev",
    );
  });

  it("rejects canonical hosts that are not the apex or www", () => {
    expect(() => deriveAlternateHost("provisionless.dev", "docs.provisionless.dev")).toThrow(
      /Canonical host must be/,
    );
  });
});

describe("analyticsLambdaEnvironment", () => {
  it("passes a normalized measurement ID to the Lambda whenever one is configured", () => {
    expect(analyticsLambdaEnvironment({ NEXT_PUBLIC_GA_MEASUREMENT_ID: " g-dvr23rvkrs " })).toEqual(
      { NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-DVR23RVKRS" },
    );
  });

  it("omits the variable when unset or invalid", () => {
    expect(analyticsLambdaEnvironment({})).toEqual({});
    expect(analyticsLambdaEnvironment({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "not-ga" })).toEqual({});
  });
});

describe("verificationLambdaEnvironment", () => {
  it("passes trimmed verification tokens to the Lambda and omits blank values", () => {
    expect(
      verificationLambdaEnvironment({
        NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: " google-token ",
        NEXT_PUBLIC_BING_SITE_VERIFICATION: "bing-token",
      }),
    ).toEqual({
      NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: "google-token",
      NEXT_PUBLIC_BING_SITE_VERIFICATION: "bing-token",
    });
    expect(
      verificationLambdaEnvironment({
        NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: " ",
        NEXT_PUBLIC_BING_SITE_VERIFICATION: undefined,
      }),
    ).toEqual({});
  });
});

describe("parseDeployArgs", () => {
  const baseEnv = { CLOUDFLARE_API_TOKEN: "cf-token" };

  it("uses environment defaults and derives the alternate host and site URL", () => {
    const config = parseDeployArgs([], {
      env: {
        ...baseEnv,
        WEBSITE_DOMAIN: "provisionless.dev",
        WEBSITE_CANONICAL_HOST: "provisionless.dev",
        AWS_REGION: "us-west-2",
        CLOUDFLARE_ZONE_ID: "zone-123",
      },
      packageRoot: "/repo/packages/website",
    });

    expect(config).toMatchObject({
      domain: "provisionless.dev",
      canonicalHost: "provisionless.dev",
      alternateHost: "www.provisionless.dev",
      siteUrl: "https://provisionless.dev",
      region: "us-west-2",
      cloudflareToken: "cf-token",
      cloudflareZoneId: "zone-123",
      dryRun: false,
      skipBuild: false,
      openNextDir: "/repo/packages/website/.open-next",
    });
  });

  it("prefers flags over environment values and supports the www canonical host", () => {
    const config = parseDeployArgs(
      [
        "--domain",
        "provisionless.dev",
        "--canonical-host=www.provisionless.dev",
        "--region",
        "eu-west-1",
        "--account-id",
        "123456789012",
        "--skip-build",
      ],
      { env: { ...baseEnv, WEBSITE_DOMAIN: "ignored.example" } },
    );

    expect(config).toMatchObject({
      domain: "provisionless.dev",
      canonicalHost: "www.provisionless.dev",
      alternateHost: "provisionless.dev",
      siteUrl: "https://www.provisionless.dev",
      region: "eu-west-1",
      accountId: "123456789012",
      skipBuild: true,
    });
    expect(config.dryRun).toBe(false);
  });

  it("accepts dry-run without a Cloudflare token and defaults the region", () => {
    const config = parseDeployArgs(["--domain", "provisionless.dev", "--dry-run"], {
      env: {},
    });
    expect(config.dryRun).toBe(true);
    expect(config.region).toBe(DEFAULT_REGION);
    expect(config.cloudflareToken).toBeUndefined();
  });

  it("rejects real deploys without a Cloudflare token", () => {
    expect(() => parseDeployArgs(["--domain", "provisionless.dev"], { env: {} })).toThrow(
      /CLOUDFLARE_API_TOKEN is required/,
    );
  });

  it("rejects missing domains, unknown flags, and invalid values", () => {
    expect(() => parseDeployArgs([], { env: baseEnv })).toThrow(/Missing domain/);
    expect(() => parseDeployArgs(["--domain"], { env: baseEnv })).toThrow(/Missing value/);
    expect(() =>
      parseDeployArgs(["--domain", "provisionless.dev", "--nope"], { env: baseEnv }),
    ).toThrow(/Unknown option/);
    expect(() =>
      parseDeployArgs(["--domain", "provisionless.dev", "--region", "mars"], { env: baseEnv }),
    ).toThrow(/Invalid AWS region/);
    expect(() =>
      parseDeployArgs(["--domain", "provisionless.dev", "--account-id", "123"], {
        env: baseEnv,
      }),
    ).toThrow(/Invalid AWS account id/);
  });
});
