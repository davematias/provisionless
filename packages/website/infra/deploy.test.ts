import { describe, expect, it } from "vitest";

import { isLiveFunctionReady } from "./deploy.ts";

describe("isLiveFunctionReady", () => {
  it("accepts published LIVE-stage statuses, including the initial UNASSOCIATED state", () => {
    expect(isLiveFunctionReady("UNASSOCIATED")).toBe(true);
    expect(isLiveFunctionReady("ASSOCIATED")).toBe(true);
    expect(isLiveFunctionReady("DEPLOYED")).toBe(true);
  });

  it("rejects unpublished, transitional, invalid, and missing statuses", () => {
    expect(isLiveFunctionReady("UNPUBLISHED")).toBe(false);
    expect(isLiveFunctionReady("PUBLISHING")).toBe(false);
    expect(isLiveFunctionReady("INVALID")).toBe(false);
    expect(isLiveFunctionReady(undefined)).toBe(false);
  });
});
