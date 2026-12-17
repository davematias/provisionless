import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it } from "vitest";

import {
  loadConfig,
  resolveAlarmEmail,
  resolveApiLogLevel,
  resolveAppPrefix,
  resolveDomains,
  resolveEmailFrom,
  resolveLambdaMemory,
  resolveLogRetention,
  resolveRegion,
  saveConfig,
} from "./config.ts";

function tempRepo(): string {
  return mkdtempSync(join(tmpdir(), "provisionless-config-"));
}

const noop = (): void => undefined;

it("saves and loads the app prefix", () => {
  const repo = tempRepo();
  saveConfig(repo, { appPrefix: "demo" });

  expect(loadConfig(repo)).toEqual({ appPrefix: "demo" });
});

it("returns undefined when there is no config file", () => {
  expect(loadConfig(tempRepo())).toBeUndefined();
});

it("uses the --prefix flag and persists it", async () => {
  const repo = tempRepo();

  const prefix = await resolveAppPrefix({
    repoRoot: repo,
    prefix: "demo",
    ask: async () => "",
    log: noop,
    persist: true,
  });

  expect(prefix).toBe("demo");
  expect(loadConfig(repo)?.appPrefix).toBe("demo");
});

it("reuses a saved prefix when confirmed", async () => {
  const repo = tempRepo();
  saveConfig(repo, { appPrefix: "saved" });

  const prefix = await resolveAppPrefix({
    repoRoot: repo,
    ask: async () => "y",
    log: noop,
    persist: true,
  });

  expect(prefix).toBe("saved");
});

it("prompts for a new prefix when the saved one is rejected", async () => {
  const repo = tempRepo();
  saveConfig(repo, { appPrefix: "old" });
  const answers = ["n", "fresh"];

  const prefix = await resolveAppPrefix({
    repoRoot: repo,
    ask: async () => answers.shift() ?? "",
    log: noop,
    persist: true,
  });

  expect(prefix).toBe("fresh");
  expect(loadConfig(repo)?.appPrefix).toBe("fresh");
});

it("rejects an invalid prefix", async () => {
  await expect(
    resolveAppPrefix({
      repoRoot: tempRepo(),
      prefix: "Bad_Prefix",
      ask: async () => "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow();
});

it("saves and reuses custom domains", async () => {
  const repo = tempRepo();

  const domains = await resolveDomains({
    repoRoot: repo,
    adminDomain: "admin.example.com",
    apiDomain: "api.example.com",
    hostedZone: "Z0123456789",
    ask: async () => "",
    log: noop,
    persist: true,
  });

  expect(domains).toEqual({
    adminDomain: "admin.example.com",
    apiDomain: "api.example.com",
    hostedZone: "Z0123456789",
  });
  expect(loadConfig(repo)?.adminDomain).toBe("admin.example.com");

  const reused = await resolveDomains({
    repoRoot: repo,
    ask: async () => "y",
    log: noop,
    persist: true,
  });
  expect(reused.adminDomain).toBe("admin.example.com");
});

it("allows deploying without custom domains", async () => {
  const domains = await resolveDomains({
    repoRoot: tempRepo(),
    ask: async () => "",
    log: noop,
    persist: true,
  });

  expect(domains).toEqual({ adminDomain: undefined, apiDomain: undefined, hostedZone: undefined });
});

it("skips domain prompts entirely when noDomains is set", async () => {
  const repo = tempRepo();
  saveConfig(repo, {
    appPrefix: "demo",
    adminDomain: "admin.example.com",
    apiDomain: "api.example.com",
  });
  const asked: string[] = [];

  const domains = await resolveDomains({
    repoRoot: repo,
    noDomains: true,
    ask: async (question) => {
      asked.push(question);
      return "";
    },
    log: noop,
    persist: true,
  });

  expect(domains).toEqual({});
  expect(asked).toEqual([]);
  expect(loadConfig(repo)?.adminDomain).toBe("admin.example.com");
});

it("rejects combining noDomains with explicit domains", async () => {
  await expect(
    resolveDomains({
      repoRoot: tempRepo(),
      noDomains: true,
      adminDomain: "admin.example.com",
      ask: async () => "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow();
});

it("rejects an invalid domain", async () => {
  await expect(
    resolveDomains({
      repoRoot: tempRepo(),
      adminDomain: "not a domain",
      ask: async () => "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow();
});

it("saves and reuses a Cloudflare zone without persisting a token", async () => {
  const repo = tempRepo();
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  process.env.CLOUDFLARE_API_TOKEN = "cf-secret-token";
  try {
    const domains = await resolveDomains({
      repoRoot: repo,
      adminDomain: "admin.example.com",
      apiDomain: "api.example.com",
      cloudflareZone: "example.com",
      ask: async () => "",
      log: noop,
      persist: true,
    });

    expect(domains).toEqual({
      adminDomain: "admin.example.com",
      apiDomain: "api.example.com",
      hostedZone: undefined,
      cloudflareZone: "example.com",
    });
    expect(loadConfig(repo)?.cloudflareZone).toBe("example.com");
    expect(JSON.stringify(loadConfig(repo))).not.toContain("cf-secret-token");

    const reused = await resolveDomains({
      repoRoot: repo,
      ask: async () => "y",
      log: noop,
      persist: true,
    });
    expect(reused).toMatchObject({
      adminDomain: "admin.example.com",
      apiDomain: "api.example.com",
      cloudflareZone: "example.com",
      hostedZone: undefined,
    });
  } finally {
    if (previousToken === undefined) {
      delete process.env.CLOUDFLARE_API_TOKEN;
    } else {
      process.env.CLOUDFLARE_API_TOKEN = previousToken;
    }
  }
});

it("rejects combining Route 53 and Cloudflare zones", async () => {
  await expect(
    resolveDomains({
      repoRoot: tempRepo(),
      adminDomain: "admin.example.com",
      hostedZone: "Z0123456789",
      cloudflareZone: "example.com",
      ask: async () => "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow(/Cannot combine --hosted-zone with --cloudflare-zone/);

  await expect(
    resolveDomains({
      repoRoot: tempRepo(),
      ask: async (question) =>
        question.startsWith("Route 53")
          ? "Z9"
          : question.startsWith("Cloudflare")
            ? "example.com"
            : "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow(/either a Route 53 hosted zone or a Cloudflare zone, not both/);
});

it("rejects combining --no-domains with a Cloudflare zone", async () => {
  await expect(
    resolveDomains({
      repoRoot: tempRepo(),
      noDomains: true,
      cloudflareZone: "example.com",
      ask: async () => "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow(/Cannot combine --no-domains .* --cloudflare-zone/);
});

it("rejects an invalid Cloudflare zone name or id", async () => {
  await expect(
    resolveDomains({
      repoRoot: tempRepo(),
      adminDomain: "admin.example.com",
      cloudflareZone: "not a zone",
      ask: async () => "",
      log: noop,
      persist: true,
    }),
  ).rejects.toThrow(/Invalid Cloudflare zone/);
});

it("switches DNS providers when a different provider flag is passed", async () => {
  const repo = tempRepo();
  saveConfig(repo, {
    appPrefix: "demo",
    adminDomain: "admin.example.com",
    hostedZone: "Z0123456789",
  });

  const cloudflare = await resolveDomains({
    repoRoot: repo,
    cloudflareZone: "example.com",
    ask: async () => "",
    log: noop,
    persist: true,
  });
  expect(cloudflare.hostedZone).toBeUndefined();
  expect(cloudflare.cloudflareZone).toBe("example.com");
  expect(loadConfig(repo)?.hostedZone).toBeUndefined();
  expect(loadConfig(repo)?.cloudflareZone).toBe("example.com");

  const route53 = await resolveDomains({
    repoRoot: repo,
    hostedZone: "Z0123456789",
    ask: async () => "",
    log: noop,
    persist: true,
  });
  expect(route53.cloudflareZone).toBeUndefined();
  expect(route53.hostedZone).toBe("Z0123456789");
  expect(loadConfig(repo)?.cloudflareZone).toBeUndefined();
  expect(loadConfig(repo)?.hostedZone).toBe("Z0123456789");
});

it("uses the --region flag and persists it", async () => {
  const repo = tempRepo();

  const region = await resolveRegion({
    repoRoot: repo,
    region: "eu-west-1",
    ask: async () => "",
    log: noop,
    persist: true,
  });

  expect(region).toBe("eu-west-1");
  expect(loadConfig(repo)?.region).toBe("eu-west-1");
});

it("uses the saved region without prompting", async () => {
  const repo = tempRepo();
  saveConfig(repo, { appPrefix: "demo", region: "ap-southeast-2" });
  let promptCount = 0;

  const region = await resolveRegion({
    repoRoot: repo,
    ask: async () => {
      promptCount += 1;
      return "";
    },
    log: noop,
    persist: true,
  });

  expect(region).toBe("ap-southeast-2");
  expect(promptCount).toBe(0);
});

it("prompts for a region and defaults to us-east-1", async () => {
  const previous = process.env.AWS_REGION;
  delete process.env.AWS_REGION;

  try {
    const region = await resolveRegion({
      repoRoot: tempRepo(),
      ask: async () => "",
      log: noop,
      persist: true,
    });
    expect(region).toBe("us-east-1");
  } finally {
    if (previous !== undefined) {
      process.env.AWS_REGION = previous;
    }
  }
});

it("does not persist during a dry run", async () => {
  const repo = tempRepo();

  const prefix = await resolveAppPrefix({
    repoRoot: repo,
    prefix: "demo",
    ask: async () => "",
    log: noop,
    persist: false,
  });

  expect(prefix).toBe("demo");
  expect(loadConfig(repo)).toBeUndefined();
});

it("saves and reuses the SES sender address", () => {
  const repo = tempRepo();

  const emailFrom = resolveEmailFrom({
    repoRoot: repo,
    emailFrom: "no-reply@example.com",
    log: noop,
    persist: true,
  });

  expect(emailFrom).toBe("no-reply@example.com");
  expect(loadConfig(repo)?.emailFrom).toBe("no-reply@example.com");

  expect(resolveEmailFrom({ repoRoot: repo, log: noop, persist: true })).toBe(
    "no-reply@example.com",
  );
});

it("leaves email delivery disabled when no sender is configured", () => {
  const logs: string[] = [];

  const emailFrom = resolveEmailFrom({
    repoRoot: tempRepo(),
    log: (message) => logs.push(message),
    persist: true,
  });

  expect(emailFrom).toBeUndefined();
  expect(logs.some((message) => message.includes("password reset links will be logged"))).toBe(
    true,
  );
});

it("rejects an invalid SES sender address", () => {
  expect(() =>
    resolveEmailFrom({
      repoRoot: tempRepo(),
      emailFrom: "not-an-email",
      log: noop,
      persist: true,
    }),
  ).toThrow();
});

it("does not persist the SES sender during a dry run", () => {
  const repo = tempRepo();

  resolveEmailFrom({
    repoRoot: repo,
    emailFrom: "no-reply@example.com",
    log: noop,
    persist: false,
  });

  expect(loadConfig(repo)?.emailFrom).toBeUndefined();
});

it("saves and reuses the alarm email address", () => {
  const repo = tempRepo();

  const alarmEmail = resolveAlarmEmail({
    repoRoot: repo,
    alarmEmail: "ops@example.com",
    log: noop,
    persist: true,
  });

  expect(alarmEmail).toBe("ops@example.com");
  expect(loadConfig(repo)?.alarmEmail).toBe("ops@example.com");

  expect(resolveAlarmEmail({ repoRoot: repo, log: noop, persist: true })).toBe("ops@example.com");
});

it("leaves alarm notifications without an email subscriber when unset", () => {
  const logs: string[] = [];

  const alarmEmail = resolveAlarmEmail({
    repoRoot: tempRepo(),
    log: (message) => logs.push(message),
    persist: true,
  });

  expect(alarmEmail).toBeUndefined();
  expect(logs.some((message) => message.includes("without an email subscriber"))).toBe(true);
});

it("rejects an invalid alarm email address", () => {
  expect(() =>
    resolveAlarmEmail({
      repoRoot: tempRepo(),
      alarmEmail: "not-an-email",
      log: noop,
      persist: true,
    }),
  ).toThrow();
});

it("does not persist the alarm email during a dry run", () => {
  const repo = tempRepo();

  resolveAlarmEmail({
    repoRoot: repo,
    alarmEmail: "ops@example.com",
    log: noop,
    persist: false,
  });

  expect(loadConfig(repo)?.alarmEmail).toBeUndefined();
});

it("saves and reuses the API log level", () => {
  const repo = tempRepo();

  expect(resolveApiLogLevel({ repoRoot: repo, logLevel: "warn", persist: true })).toBe("warn");
  expect(loadConfig(repo)?.apiLogLevel).toBe("warn");
  expect(resolveApiLogLevel({ repoRoot: repo, persist: true })).toBe("warn");
  expect(resolveApiLogLevel({ repoRoot: tempRepo(), persist: true })).toBe("info");
});

it("rejects an invalid API log level", () => {
  expect(() =>
    resolveApiLogLevel({ repoRoot: tempRepo(), logLevel: "verbose", persist: true }),
  ).toThrow(/Invalid API log level/);
});

it("does not persist the API log level during a dry run", () => {
  const repo = tempRepo();

  resolveApiLogLevel({ repoRoot: repo, logLevel: "debug", persist: false });

  expect(loadConfig(repo)?.apiLogLevel).toBeUndefined();
});

it("defaults log retention to 30 days", () => {
  const repo = tempRepo();

  expect(resolveLogRetention({ repoRoot: repo, persist: true })).toBe(30);
  expect(loadConfig(repo)?.logRetention).toBeUndefined();
});

it("reuses a saved log retention period", () => {
  const repo = tempRepo();
  saveConfig(repo, { appPrefix: "demo", logRetention: 14 });

  expect(resolveLogRetention({ repoRoot: repo, persist: true })).toBe(14);
});

it("persists an explicit log retention period", () => {
  const repo = tempRepo();

  expect(resolveLogRetention({ repoRoot: repo, retention: 7, persist: true })).toBe(7);
  expect(loadConfig(repo)?.logRetention).toBe(7);
});

it("does not persist log retention during a dry run", () => {
  const repo = tempRepo();

  resolveLogRetention({ repoRoot: repo, retention: 7, persist: false });

  expect(loadConfig(repo)?.logRetention).toBeUndefined();
});

it("rejects unsupported log retention periods", () => {
  const repo = tempRepo();

  expect(() => resolveLogRetention({ repoRoot: repo, retention: 0, persist: true })).toThrow(
    /at least 1/,
  );
  expect(() => resolveLogRetention({ repoRoot: repo, retention: 2, persist: true })).toThrow(
    /must be one of/,
  );
});

it("leaves Lambda memory unset when there is no override", () => {
  expect(resolveLambdaMemory({ repoRoot: tempRepo(), persist: true })).toBeUndefined();
});

it("reuses a saved Lambda memory size", () => {
  const repo = tempRepo();
  saveConfig(repo, { appPrefix: "demo", lambdaMemory: 512 });

  expect(resolveLambdaMemory({ repoRoot: repo, persist: true })).toBe(512);
});

it("persists an explicit Lambda memory size", () => {
  const repo = tempRepo();

  expect(resolveLambdaMemory({ repoRoot: repo, memory: 512, persist: true })).toBe(512);
  expect(loadConfig(repo)?.lambdaMemory).toBe(512);
});

it("does not persist Lambda memory during a dry run", () => {
  const repo = tempRepo();

  resolveLambdaMemory({ repoRoot: repo, memory: 512, persist: false });

  expect(loadConfig(repo)?.lambdaMemory).toBeUndefined();
});

it("rejects Lambda memory sizes outside the Lambda range", () => {
  const repo = tempRepo();

  expect(() => resolveLambdaMemory({ repoRoot: repo, memory: 127, persist: true })).toThrow(
    /between 128 and 10240/,
  );
  expect(() => resolveLambdaMemory({ repoRoot: repo, memory: 10241, persist: true })).toThrow(
    /between 128 and 10240/,
  );
  expect(() => resolveLambdaMemory({ repoRoot: repo, memory: 512.5, persist: true })).toThrow(
    /whole number/,
  );
});
