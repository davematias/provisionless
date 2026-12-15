import type {
  CacheBehavior,
  DefaultCacheBehavior,
  DistributionConfig,
  FunctionAssociation,
  Method,
  Origin,
} from "@aws-sdk/client-cloudfront";

export const CACHING_DISABLED_POLICY = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad";
export const CACHING_OPTIMIZED_POLICY = "658327ea-f89d-4fab-a63d-7e88639e58f6";
export const ALL_VIEWER_EXCEPT_HOST_POLICY = "b689b0a8-53d0-40ab-baf2-68738e2966ac";
export const ALL_VIEWER_POLICY = "216adef6-5c7f-47e4-b989-5492eafa07d3";

export type OriginName = "s3" | "default" | "imageOptimizer";

export interface OpenNextOutput {
  origins: {
    s3: { copy: Array<{ from: string; to: string }> };
    default: { bundle: string; handler: string };
    imageOptimizer: { bundle: string; handler: string };
  };
  additionalProps?: {
    revalidationFunction?: { bundle: string; handler: string };
  };
  behaviors: Array<{ pattern: string; origin: OriginName }>;
}

export interface WebsiteDomainConfig {
  canonicalHost: string;
  /** Every host served by the distribution, canonical first, then redirecting alternates. */
  names: string[];
  certificateArn: string;
  redirectFunctionArn: string;
}

/** CloudFront viewer-request function that permanently redirects every non-canonical host. */
export function redirectFunctionCode(canonicalHost: string): string {
  return `function handler(event) {
  var request = event.request;
  var host = request.headers.host.value;
  var canonical = ${JSON.stringify(canonicalHost)};
  if (host === canonical) {
    return request;
  }
  var location = "https://" + canonical + request.uri;
  var querystring = "";
  for (var key in request.querystring) {
    if (querystring === "") {
      querystring = "?";
    } else {
      querystring = querystring + "&";
    }
    querystring = querystring + key + "=" + request.querystring[key].value;
  }
  return {
    statusCode: 301,
    statusDescription: "Moved Permanently",
    headers: { location: { value: location + querystring } },
  };
}`;
}

export function buildOrigins(
  s3Domain: string,
  s3OacId: string,
  serverDomain: string,
  imageDomain: string,
  lambdaOacId: string,
): Origin[] {
  const lambdaOrigin = (domain: string): Omit<Origin, "Id"> => ({
    DomainName: domain,
    CustomHeaders: { Quantity: 0, Items: [] },
    OriginAccessControlId: lambdaOacId,
    ConnectionAttempts: 3,
    ConnectionTimeout: 10,
    CustomOriginConfig: {
      HTTPPort: 80,
      HTTPSPort: 443,
      OriginProtocolPolicy: "https-only",
      OriginSslProtocols: { Quantity: 1, Items: ["TLSv1.2"] },
      OriginReadTimeout: 30,
      OriginKeepaliveTimeout: 5,
    },
  });

  return [
    {
      Id: "s3",
      DomainName: s3Domain,
      OriginPath: "/_assets",
      CustomHeaders: { Quantity: 0, Items: [] },
      OriginAccessControlId: s3OacId,
      ConnectionAttempts: 3,
      ConnectionTimeout: 10,
      S3OriginConfig: { OriginAccessIdentity: "" },
    },
    { ...lambdaOrigin(serverDomain), Id: "default" },
    { ...lambdaOrigin(imageDomain), Id: "imageOptimizer" },
  ];
}

const REDIRECT_ASSOCIATIONS = (
  functionArn: string,
): { Quantity: number; Items: FunctionAssociation[] } => ({
  Quantity: 1,
  Items: [{ EventType: "viewer-request", FunctionARN: functionArn }],
});

export function buildWebsiteDistributionConfig(
  output: OpenNextOutput,
  origins: Origin[],
  callerReference: string,
  comment: string,
  domain: WebsiteDomainConfig,
): DistributionConfig {
  const cachePolicyFor = (origin: OriginName): string =>
    origin === "s3" || origin === "imageOptimizer"
      ? CACHING_OPTIMIZED_POLICY
      : CACHING_DISABLED_POLICY;

  const allowedItems: Method[] = ["GET", "HEAD", "OPTIONS"];
  const cachedItems: Method[] = ["GET", "HEAD"];
  const allowedMethods = { Quantity: allowedItems.length, Items: allowedItems };
  const cachedMethods = { Quantity: cachedItems.length, Items: cachedItems };
  const functionAssociations = REDIRECT_ASSOCIATIONS(domain.redirectFunctionArn);

  const defaultBehavior: DefaultCacheBehavior = {
    TargetOriginId: "default",
    ViewerProtocolPolicy: "redirect-to-https",
    AllowedMethods: { ...allowedMethods, CachedMethods: cachedMethods },
    CachePolicyId: CACHING_DISABLED_POLICY,
    OriginRequestPolicyId: ALL_VIEWER_EXCEPT_HOST_POLICY,
    FunctionAssociations: functionAssociations,
  };

  const orderedCacheBehaviors: CacheBehavior[] = output.behaviors
    .filter((behavior) => behavior.pattern !== "*")
    .map((behavior) => ({
      PathPattern: behavior.pattern,
      TargetOriginId: behavior.origin,
      ViewerProtocolPolicy: "redirect-to-https",
      AllowedMethods: { ...allowedMethods, CachedMethods: cachedMethods },
      CachePolicyId: cachePolicyFor(behavior.origin),
      OriginRequestPolicyId:
        behavior.origin === "imageOptimizer" ? ALL_VIEWER_POLICY : ALL_VIEWER_EXCEPT_HOST_POLICY,
      FunctionAssociations: functionAssociations,
    }));

  return {
    CallerReference: callerReference,
    Comment: comment,
    Aliases: { Quantity: domain.names.length, Items: domain.names },
    Enabled: true,
    HttpVersion: "http2and3",
    PriceClass: "PriceClass_100",
    Origins: { Quantity: origins.length, Items: origins },
    DefaultCacheBehavior: defaultBehavior,
    CacheBehaviors: { Quantity: orderedCacheBehaviors.length, Items: orderedCacheBehaviors },
    ViewerCertificate: {
      ACMCertificateArn: domain.certificateArn,
      SSLSupportMethod: "sni-only",
      MinimumProtocolVersion: "TLSv1.2_2021",
    },
  };
}

export function viewerCertificateForUpdate(
  desired: DistributionConfig["ViewerCertificate"],
  existing: DistributionConfig["ViewerCertificate"],
): DistributionConfig["ViewerCertificate"] {
  if (!desired?.CloudFrontDefaultCertificate) {
    return desired;
  }
  if (existing?.CloudFrontDefaultCertificate) {
    return existing;
  }
  return { CloudFrontDefaultCertificate: true, MinimumProtocolVersion: "TLSv1" };
}
