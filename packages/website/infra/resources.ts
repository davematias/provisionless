import { createHash } from "node:crypto";

export const APP_NAME = "provisionless-website";
export const MANAGED_TAG_KEY = "provisionless:managed";
export const APP_TAG_KEY = "provisionless:app";

export interface AwsTag {
  Key: string;
  Value: string;
}

export interface WebsiteResourceNames {
  assetsBucket: string;
  tagCacheTable: string;
  revalidationQueue: string;
  revalidationDlq: string;
  role: string;
  serverFunction: string;
  imageFunction: string;
  revalidationFunction: string;
  distributionComment: string;
  s3Oac: string;
  lambdaOac: string;
  redirectFunction: string;
}

function cloudFrontFunctionName(desired: string): string {
  if (desired.length <= 32) {
    return desired;
  }
  const digest = createHash("sha256").update(desired).digest("hex").slice(0, 8);
  const base = desired.slice(0, 23).replace(/-+$/, "");
  return `${base}-${digest}`;
}

/** Resource names for the marketing website deployment in one AWS account. */
export function websiteResourceNames(accountId: string): WebsiteResourceNames {
  if (!/^\d{12}$/.test(accountId)) {
    throw new Error(`Invalid AWS account id: ${accountId}`);
  }
  return {
    assetsBucket: `${APP_NAME}-assets-${accountId}`,
    tagCacheTable: `${APP_NAME}-tag-cache`,
    revalidationQueue: `${APP_NAME}-revalidation.fifo`,
    revalidationDlq: `${APP_NAME}-revalidation-dlq.fifo`,
    role: `${APP_NAME}-lambda-role`,
    serverFunction: `${APP_NAME}-server`,
    imageFunction: `${APP_NAME}-image`,
    revalidationFunction: `${APP_NAME}-revalidation`,
    distributionComment: APP_NAME,
    s3Oac: `${APP_NAME}-s3`,
    lambdaOac: `${APP_NAME}-lambda`,
    redirectFunction: cloudFrontFunctionName(`${APP_NAME}-redirect`),
  };
}

/** Tags for APIs that accept a key/value map (Lambda, SQS). */
export function deploymentTags(): Record<string, string> {
  return { [MANAGED_TAG_KEY]: "true", [APP_TAG_KEY]: APP_NAME };
}

/** Tags for APIs that accept a list of `{ Key, Value }` objects (IAM, ACM, DynamoDB, S3). */
export function deploymentTagList(): AwsTag[] {
  return [
    { Key: MANAGED_TAG_KEY, Value: "true" },
    { Key: APP_TAG_KEY, Value: APP_NAME },
  ];
}

/** Tags for CloudFront, which wraps the list in an `Items` object. */
export function cloudFrontTagSet(): { Items: AwsTag[] } {
  return { Items: deploymentTagList() };
}

export function isAwsError(error: unknown, name: string): boolean {
  return typeof error === "object" && error !== null && (error as { name?: string }).name === name;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
