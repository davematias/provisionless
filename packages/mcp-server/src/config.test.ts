import { expect, it } from "vitest";

import { readConfig } from "./config.ts";

it("reads the API URL and session token", () => {
  const config = readConfig({
    PROVISIONLESS_API_URL: "https://api.example.com/",
    PROVISIONLESS_SESSION_TOKEN: "token",
  });

  expect(config).toEqual({
    apiUrl: "https://api.example.com",
    token: "token",
    timeoutMs: 30_000,
  });
});

it("accepts a custom timeout", () => {
  const config = readConfig({
    PROVISIONLESS_API_URL: "https://api.example.com",
    PROVISIONLESS_SESSION_TOKEN: "token",
    PROVISIONLESS_TIMEOUT_MS: "5000",
  });

  expect(config.timeoutMs).toBe(5000);
});

it("requires the API URL", () => {
  expect(() => readConfig({ PROVISIONLESS_SESSION_TOKEN: "token" })).toThrow(
    /PROVISIONLESS_API_URL is required/,
  );
});

it("requires the session token", () => {
  expect(() => readConfig({ PROVISIONLESS_API_URL: "https://api.example.com" })).toThrow(
    /PROVISIONLESS_SESSION_TOKEN is required/,
  );
});

it("rejects an invalid timeout", () => {
  expect(() =>
    readConfig({
      PROVISIONLESS_API_URL: "https://api.example.com",
      PROVISIONLESS_SESSION_TOKEN: "token",
      PROVISIONLESS_TIMEOUT_MS: "soon",
    }),
  ).toThrow(/PROVISIONLESS_TIMEOUT_MS/);
});
