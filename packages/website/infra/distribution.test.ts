import { describe, expect, it } from "vitest";

import {
  ALL_VIEWER_EXCEPT_HOST_POLICY,
  ALL_VIEWER_POLICY,
  CACHING_DISABLED_POLICY,
  CACHING_OPTIMIZED_POLICY,
  buildOrigins,
  buildWebsiteDistributionConfig,
  redirectFunctionCode,
  viewerCertificateForUpdate,
  type OpenNextOutput,
} from "./distribution.ts";

const output: OpenNextOutput = {
  origins: {
    s3: { copy: [] },
    default: { bundle: ".open-next/server-functions/default", handler: "index.handler" },
    imageOptimizer: { bundle: ".open-next/image-optimization-function", handler: "index.handler" },
  },
  behaviors: [
    { pattern: "_next/image*", origin: "imageOptimizer" },
    { pattern: "_next/data/*", origin: "default" },
    { pattern: "*", origin: "default" },
    { pattern: "BUILD_ID", origin: "s3" },
    { pattern: "_next/*", origin: "s3" },
    { pattern: "social-preview.png", origin: "s3" },
  ],
};

const domain = {
  canonicalHost: "provisionless.dev",
  names: ["provisionless.dev", "www.provisionless.dev"],
  certificateArn: "arn:aws:acm:us-east-1:123456789012:certificate/abc",
  redirectFunctionArn: "arn:aws:cloudfront::123456789012:function/provisionless-website-redirect",
};

describe("redirectFunctionCode", () => {
  it("redirects non-canonical hosts to the canonical host and preserves query strings", () => {
    const code = redirectFunctionCode("provisionless.dev");
    expect(code).toContain('var canonical = "provisionless.dev";');
    expect(code).toContain("statusCode: 301");
    expect(code).toContain('var location = "https://" + canonical + request.uri;');
    expect(code).toContain("if (host === canonical)");
    expect(code).toContain("request.querystring[key].value");
  });
});

describe("buildOrigins", () => {
  it("creates the S3 and Lambda Function URL origins with origin access controls", () => {
    const origins = buildOrigins(
      "bucket.s3.us-east-1.amazonaws.com",
      "s3-oac",
      "server.lambda-url.us-east-1.on.aws",
      "image.lambda-url.us-east-1.on.aws",
      "lambda-oac",
    );
    expect(origins.map((origin) => origin.Id)).toEqual(["s3", "default", "imageOptimizer"]);
    expect(origins[0]).toMatchObject({
      DomainName: "bucket.s3.us-east-1.amazonaws.com",
      OriginPath: "/_assets",
      OriginAccessControlId: "s3-oac",
      S3OriginConfig: { OriginAccessIdentity: "" },
    });
    expect(origins[1]).toMatchObject({
      DomainName: "server.lambda-url.us-east-1.on.aws",
      OriginAccessControlId: "lambda-oac",
      CustomOriginConfig: { OriginProtocolPolicy: "https-only" },
    });
    expect(origins[2]).toMatchObject({
      DomainName: "image.lambda-url.us-east-1.on.aws",
      OriginAccessControlId: "lambda-oac",
    });
  });
});

describe("buildWebsiteDistributionConfig", () => {
  const origins = buildOrigins(
    "bucket.s3.us-east-1.amazonaws.com",
    "s3-oac",
    "server.lambda-url.us-east-1.on.aws",
    "image.lambda-url.us-east-1.on.aws",
    "lambda-oac",
  );
  const config = buildWebsiteDistributionConfig(
    output,
    origins,
    "ref-1",
    "provisionless-website",
    domain,
  );

  it("serves both hosts with the ACM certificate and redirect function", () => {
    expect(config.Aliases).toEqual({ Quantity: 2, Items: domain.names });
    expect(config.ViewerCertificate).toEqual({
      ACMCertificateArn: domain.certificateArn,
      SSLSupportMethod: "sni-only",
      MinimumProtocolVersion: "TLSv1.2_2021",
    });
    expect(config.DefaultCacheBehavior?.FunctionAssociations).toEqual({
      Quantity: 1,
      Items: [{ EventType: "viewer-request", FunctionARN: domain.redirectFunctionArn }],
    });
    expect(config.DefaultCacheBehavior?.ViewerProtocolPolicy).toBe("redirect-to-https");
    expect(
      config.CacheBehaviors?.Items?.every(
        (behavior) => behavior.FunctionAssociations?.Quantity === 1,
      ),
    ).toBe(true);
  });

  it("maps OpenNext behaviors to origins and cache policies without a duplicate wildcard", () => {
    const behaviors = config.CacheBehaviors?.Items ?? [];
    expect(behaviors.map((behavior) => behavior.PathPattern)).toEqual([
      "_next/image*",
      "_next/data/*",
      "BUILD_ID",
      "_next/*",
      "social-preview.png",
    ]);
    expect(behaviors.find((behavior) => behavior.PathPattern === "_next/image*")).toMatchObject({
      TargetOriginId: "imageOptimizer",
      CachePolicyId: CACHING_OPTIMIZED_POLICY,
      OriginRequestPolicyId: ALL_VIEWER_POLICY,
    });
    expect(behaviors.find((behavior) => behavior.PathPattern === "_next/*")).toMatchObject({
      TargetOriginId: "s3",
      CachePolicyId: CACHING_OPTIMIZED_POLICY,
      OriginRequestPolicyId: ALL_VIEWER_EXCEPT_HOST_POLICY,
    });
    expect(behaviors.find((behavior) => behavior.PathPattern === "_next/data/*")).toMatchObject({
      TargetOriginId: "default",
      CachePolicyId: CACHING_DISABLED_POLICY,
    });
    expect(config.DefaultCacheBehavior).toMatchObject({
      TargetOriginId: "default",
      CachePolicyId: CACHING_DISABLED_POLICY,
      OriginRequestPolicyId: ALL_VIEWER_EXCEPT_HOST_POLICY,
    });
  });
});

describe("viewerCertificateForUpdate", () => {
  it("keeps the desired certificate and carries over default certificate state", () => {
    const desired = { ACMCertificateArn: domain.certificateArn };
    expect(viewerCertificateForUpdate(desired, { CloudFrontDefaultCertificate: true })).toBe(
      desired,
    );
    const existingDefault = {
      CloudFrontDefaultCertificate: true,
      MinimumProtocolVersion: "TLSv1" as const,
    };
    expect(
      viewerCertificateForUpdate({ CloudFrontDefaultCertificate: true }, existingDefault),
    ).toBe(existingDefault);
  });
});
