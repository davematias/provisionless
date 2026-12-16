import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

import {
  ACMClient,
  AddTagsToCertificateCommand,
  DescribeCertificateCommand,
  ListCertificatesCommand,
  RequestCertificateCommand,
  type CertificateDetail,
  type CertificateStatus,
  type DomainValidation,
} from "@aws-sdk/client-acm";
import {
  CloudFrontClient,
  CreateDistributionWithTagsCommand,
  CreateFunctionCommand as CreateCloudFrontFunctionCommand,
  CreateOriginAccessControlCommand,
  DescribeFunctionCommand,
  GetDistributionCommand,
  GetFunctionCommand as GetCloudFrontFunctionCommand,
  ListDistributionsCommand,
  ListOriginAccessControlsCommand,
  PublishFunctionCommand,
  TagResourceCommand as CloudFrontTagResourceCommand,
  UpdateDistributionCommand,
  UpdateFunctionCommand as UpdateCloudFrontFunctionCommand,
  type DefaultCacheBehavior,
  type DistributionConfig,
  type OriginAccessControlSummary,
} from "@aws-sdk/client-cloudfront";
import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  TagResourceCommand as DynamoDbTagResourceCommand,
} from "@aws-sdk/client-dynamodb";
import { zipSync } from "fflate";
import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  GetRoleCommand,
  IAMClient,
  PutRolePolicyCommand,
  TagRoleCommand,
} from "@aws-sdk/client-iam";
import {
  AddPermissionCommand,
  CreateEventSourceMappingCommand,
  CreateFunctionCommand,
  CreateFunctionUrlConfigCommand,
  GetFunctionCommand,
  GetFunctionUrlConfigCommand,
  LambdaClient,
  TagResourceCommand as LambdaTagResourceCommand,
  UpdateFunctionCodeCommand,
  UpdateFunctionConfigurationCommand,
} from "@aws-sdk/client-lambda";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  PutBucketTaggingCommand,
  PutObjectCommand,
  S3Client,
  type BucketLocationConstraint,
} from "@aws-sdk/client-s3";
import {
  CreateQueueCommand,
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import { GetCallerIdentityCommand, STSClient } from "@aws-sdk/client-sts";

import { CloudflareDns, type ValidationRecord } from "./cloudflare.ts";
import {
  analyticsLambdaEnvironment,
  verificationLambdaEnvironment,
  type WebsiteDeployConfig,
} from "./config.ts";
import {
  buildOrigins,
  buildWebsiteDistributionConfig,
  redirectFunctionCode,
  viewerCertificateForUpdate,
  type OpenNextOutput,
} from "./distribution.ts";
import {
  cloudFrontTagSet,
  deploymentTagList,
  deploymentTags,
  isAwsError,
  sleep,
  websiteResourceNames,
  type WebsiteResourceNames,
} from "./resources.ts";

export type Logger = (message: string) => void;

const LAMBDA_RUNTIME = "nodejs22.x";
const BASIC_EXECUTION_POLICY = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole";

const ASSUME_ROLE_POLICY = JSON.stringify({
  Version: "2012-10-17",
  Statement: [
    {
      Effect: "Allow",
      Principal: { Service: "lambda.amazonaws.com" },
      Action: "sts:AssumeRole",
    },
  ],
});

const CONTENT_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".css": "text/css",
  ".html": "text/html",
  ".ico": "image/x-icon",
  ".js": "text/javascript",
  ".json": "application/json",
  ".map": "application/json",
  ".mjs": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

function contentTypeFor(path: string): string {
  const dot = path.lastIndexOf(".");
  return (
    (dot >= 0 ? CONTENT_TYPES[path.slice(dot).toLowerCase()] : undefined) ??
    "application/octet-stream"
  );
}

function bundleDir(openNextDir: string, bundle: string): string {
  return join(openNextDir, bundle.replace(".open-next/", ""));
}

function collectFiles(dir: string): Record<string, Uint8Array> {
  const entries: Record<string, Uint8Array> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const key = relative(dir, full).split(sep).join("/");
        entries[key] = new Uint8Array(readFileSync(full));
      }
    }
  };
  walk(dir);
  return entries;
}

export function zipDirectory(dir: string): Buffer {
  return Buffer.from(zipSync(collectFiles(dir), { level: 6 }));
}

export function readOpenNextOutput(openNextDir: string): OpenNextOutput {
  const outputPath = join(openNextDir, "open-next.output.json");
  if (!existsSync(outputPath)) {
    throw new Error(
      `No OpenNext build found at ${outputPath}. Run \`npm run build:lambda --workspace=@provisionless/website\` first.`,
    );
  }
  return JSON.parse(readFileSync(outputPath, "utf8")) as OpenNextOutput;
}

interface WebsiteClients {
  sts: STSClient;
  acm: ACMClient;
  cloudfront: CloudFrontClient;
  dynamodb: DynamoDBClient;
  iam: IAMClient;
  lambda: LambdaClient;
  s3: S3Client;
  sqs: SQSClient;
}

function createClients(region: string): WebsiteClients {
  return {
    sts: new STSClient({ region }),
    // CloudFront certificates must live in us-east-1 regardless of the deployment region.
    acm: new ACMClient({ region: "us-east-1" }),
    cloudfront: new CloudFrontClient({ region: "us-east-1" }),
    dynamodb: new DynamoDBClient({ region }),
    iam: new IAMClient({ region }),
    lambda: new LambdaClient({ region }),
    s3: new S3Client({ region }),
    sqs: new SQSClient({ region }),
  };
}

interface DeployState {
  config: WebsiteDeployConfig;
  region: string;
  accountId: string;
  openNextDir: string;
  names: WebsiteResourceNames;
  clients: WebsiteClients;
  cloudflare: CloudflareDns;
  zoneId: string;
  log: Logger;
}

export interface DeployResult {
  url: string;
  distributionId: string;
  distributionDomain: string;
}

async function resolveAccountId(
  config: WebsiteDeployConfig,
  clients: WebsiteClients,
): Promise<string> {
  const identity = await clients.sts.send(new GetCallerIdentityCommand({}));
  const accountId = identity.Account;
  if (!accountId) {
    throw new Error("STS did not return an AWS account id");
  }
  if (config.accountId && config.accountId !== accountId) {
    throw new Error(
      `AWS credentials belong to account ${accountId}, but --account-id is ${config.accountId}`,
    );
  }
  return accountId;
}

async function ensureBucket(state: DeployState): Promise<void> {
  const { config, clients, names, log } = state;
  try {
    await clients.s3.send(new HeadBucketCommand({ Bucket: names.assetsBucket }));
    log(`using S3 bucket ${names.assetsBucket}`);
  } catch (error) {
    const notFound =
      isAwsError(error, "NotFound") ||
      isAwsError(error, "NoSuchBucket") ||
      (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404;
    if (!notFound) {
      throw error;
    }
    log(`creating S3 bucket ${names.assetsBucket}`);
    await clients.s3.send(
      new CreateBucketCommand({
        Bucket: names.assetsBucket,
        CreateBucketConfiguration:
          config.region === "us-east-1"
            ? undefined
            : { LocationConstraint: config.region as BucketLocationConstraint },
      }),
    );
  }
  await clients.s3.send(
    new PutBucketTaggingCommand({
      Bucket: names.assetsBucket,
      Tagging: { TagSet: deploymentTagList() },
    }),
  );
}

async function ensureTagCacheTable(state: DeployState): Promise<void> {
  const { clients, names, region, accountId, log } = state;
  const tableName = names.tagCacheTable;
  try {
    const existing = await clients.dynamodb.send(
      new DescribeTableCommand({ TableName: tableName }),
    );
    if (existing.Table?.TableStatus === "ACTIVE") {
      await clients.dynamodb.send(
        new DynamoDbTagResourceCommand({
          ResourceArn: `arn:aws:dynamodb:${region}:${accountId}:table/${tableName}`,
          Tags: deploymentTagList(),
        }),
      );
      log(`using DynamoDB table ${tableName}`);
      return;
    }
  } catch (error) {
    if (!isAwsError(error, "ResourceNotFoundException")) {
      throw error;
    }
  }

  log(`creating DynamoDB table ${tableName}`);
  await clients.dynamodb.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [
        { AttributeName: "tag", AttributeType: "S" },
        { AttributeName: "path", AttributeType: "S" },
        { AttributeName: "revalidatedAt", AttributeType: "N" },
      ],
      KeySchema: [
        { AttributeName: "tag", KeyType: "HASH" },
        { AttributeName: "path", KeyType: "RANGE" },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "revalidate",
          KeySchema: [
            { AttributeName: "path", KeyType: "HASH" },
            { AttributeName: "revalidatedAt", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
      ],
      BillingMode: "PAY_PER_REQUEST",
      Tags: deploymentTagList(),
    }),
  );

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const result = await clients.dynamodb.send(new DescribeTableCommand({ TableName: tableName }));
    if (result.Table?.TableStatus === "ACTIVE") {
      return;
    }
    await sleep(2000);
  }
  throw new Error(`Timed out waiting for DynamoDB table ${tableName}`);
}

async function queueUrlIfPresent(
  state: DeployState,
  queueName: string,
): Promise<string | undefined> {
  try {
    const existing = await state.clients.sqs.send(new GetQueueUrlCommand({ QueueName: queueName }));
    return existing.QueueUrl;
  } catch (error) {
    const missing =
      isAwsError(error, "QueueDoesNotExist") ||
      isAwsError(error, "AWS.SimpleQueueService.NonExistentQueue");
    if (!missing) {
      throw error;
    }
    return undefined;
  }
}

async function ensureQueue(state: DeployState, queueName: string): Promise<string> {
  const existing = await queueUrlIfPresent(state, queueName);
  if (existing) {
    return existing;
  }
  state.log(`creating SQS FIFO queue ${queueName}`);
  const created = await state.clients.sqs.send(
    new CreateQueueCommand({
      QueueName: queueName,
      Attributes: { FifoQueue: "true", ContentBasedDeduplication: "true" },
      tags: deploymentTags(),
    }),
  );
  if (!created.QueueUrl) {
    throw new Error("SQS did not return a queue URL");
  }
  return created.QueueUrl;
}

const REVALIDATION_MAX_RECEIVE_COUNT = 5;

async function ensureRevalidationQueue(state: DeployState): Promise<string> {
  const { names, log, clients } = state;
  const deadLetterQueueUrl = await ensureQueue(state, names.revalidationDlq);
  const attributes = await clients.sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: deadLetterQueueUrl,
      AttributeNames: ["QueueArn"],
    }),
  );
  const deadLetterQueueArn = attributes.Attributes?.QueueArn;
  if (!deadLetterQueueArn) {
    throw new Error(`Could not resolve the dead-letter queue ARN for ${names.revalidationDlq}`);
  }
  const queueUrl = await ensureQueue(state, names.revalidationQueue);
  await clients.sqs.send(
    new SetQueueAttributesCommand({
      QueueUrl: queueUrl,
      Attributes: {
        RedrivePolicy: JSON.stringify({
          deadLetterTargetArn: deadLetterQueueArn,
          maxReceiveCount: String(REVALIDATION_MAX_RECEIVE_COUNT),
        }),
      },
    }),
  );
  log(`configured revalidation queue ${names.revalidationQueue}`);
  return queueUrl;
}

async function ensureLambdaRole(state: DeployState): Promise<string> {
  const { clients, names, accountId, log } = state;
  try {
    const existing = await clients.iam.send(new GetRoleCommand({ RoleName: names.role }));
    if (existing.Role?.Arn) {
      await clients.iam.send(
        new TagRoleCommand({ RoleName: names.role, Tags: deploymentTagList() }),
      );
      return existing.Role.Arn;
    }
  } catch (error) {
    if (!isAwsError(error, "NoSuchEntityException")) {
      throw error;
    }
  }

  log(`creating IAM role ${names.role}`);
  const created = await clients.iam.send(
    new CreateRoleCommand({
      RoleName: names.role,
      AssumeRolePolicyDocument: ASSUME_ROLE_POLICY,
      Tags: deploymentTagList(),
    }),
  );
  await clients.iam.send(
    new AttachRolePolicyCommand({ RoleName: names.role, PolicyArn: BASIC_EXECUTION_POLICY }),
  );
  return created.Role?.Arn ?? `arn:aws:iam::${accountId}:role/${names.role}`;
}

async function putRolePolicy(state: DeployState, statements: unknown[]): Promise<void> {
  await state.clients.iam.send(
    new PutRolePolicyCommand({
      RoleName: state.names.role,
      PolicyName: `${state.names.distributionComment}-access`,
      PolicyDocument: JSON.stringify({ Version: "2012-10-17", Statement: statements }),
    }),
  );
}

async function waitForLambda(state: DeployState, name: string): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const result = await state.clients.lambda.send(new GetFunctionCommand({ FunctionName: name }));
    const configuration = result.Configuration;
    if (configuration?.LastUpdateStatus === "Failed") {
      throw new Error(
        `Lambda ${name} failed to update: ${configuration.StateReason ?? "unknown reason"}`,
      );
    }
    if (configuration?.State === "Active" && configuration.LastUpdateStatus !== "InProgress") {
      return;
    }
    await sleep(2000);
  }
  throw new Error(`Timed out waiting for Lambda ${name}`);
}

interface FunctionSpec {
  name: string;
  roleArn: string;
  zip: Buffer;
  handler: string;
  description: string;
  env: Record<string, string>;
  memorySize: number;
  timeout: number;
}

async function deployLambdaFunction(state: DeployState, spec: FunctionSpec): Promise<string> {
  const { region, accountId, clients, log } = state;
  const arn = `arn:aws:lambda:${region}:${accountId}:function:${spec.name}`;
  let exists = true;
  try {
    await clients.lambda.send(new GetFunctionCommand({ FunctionName: spec.name }));
  } catch (error) {
    if (isAwsError(error, "ResourceNotFoundException")) {
      exists = false;
    } else {
      throw error;
    }
  }

  if (!exists) {
    log(`creating Lambda ${spec.name}`);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      try {
        await clients.lambda.send(
          new CreateFunctionCommand({
            FunctionName: spec.name,
            Runtime: LAMBDA_RUNTIME,
            Role: spec.roleArn,
            Handler: spec.handler,
            Code: { ZipFile: spec.zip },
            Architectures: ["arm64"],
            Timeout: spec.timeout,
            MemorySize: spec.memorySize,
            Description: spec.description,
            Environment: { Variables: spec.env },
            Tags: deploymentTags(),
          }),
        );
        break;
      } catch (error) {
        if (isAwsError(error, "InvalidParameterValueException") && attempt < 11) {
          await sleep(5000);
          continue;
        }
        throw error;
      }
    }
  } else {
    log(`updating Lambda ${spec.name}`);
    await clients.lambda.send(
      new UpdateFunctionConfigurationCommand({
        FunctionName: spec.name,
        Role: spec.roleArn,
        Handler: spec.handler,
        Timeout: spec.timeout,
        MemorySize: spec.memorySize,
        Description: spec.description,
        Environment: { Variables: spec.env },
      }),
    );
    await waitForLambda(state, spec.name);
    await clients.lambda.send(
      new UpdateFunctionCodeCommand({ FunctionName: spec.name, ZipFile: spec.zip, Publish: true }),
    );
  }

  await waitForLambda(state, spec.name);
  if (exists) {
    await clients.lambda.send(
      new LambdaTagResourceCommand({ Resource: arn, Tags: deploymentTags() }),
    );
  }
  return arn;
}

async function ensureFunctionUrl(state: DeployState, functionName: string): Promise<string> {
  try {
    const existing = await state.clients.lambda.send(
      new GetFunctionUrlConfigCommand({ FunctionName: functionName }),
    );
    if (existing.FunctionUrl) {
      return existing.FunctionUrl;
    }
  } catch (error) {
    if (!isAwsError(error, "ResourceNotFoundException")) {
      throw error;
    }
  }

  state.log(`creating Function URL for ${functionName}`);
  const created = await state.clients.lambda.send(
    new CreateFunctionUrlConfigCommand({ FunctionName: functionName, AuthType: "AWS_IAM" }),
  );
  if (!created.FunctionUrl) {
    throw new Error(`No Function URL returned for ${functionName}`);
  }
  return created.FunctionUrl;
}

async function ensureOriginAccessControl(
  state: DeployState,
  name: string,
  originType: "s3" | "lambda",
): Promise<string> {
  const listed = await state.clients.cloudfront.send(new ListOriginAccessControlsCommand({}));
  const existing = (listed.OriginAccessControlList?.Items ?? []).find(
    (item: OriginAccessControlSummary) => item.Name === name,
  );
  if (existing?.Id) {
    return existing.Id;
  }

  state.log(`creating CloudFront origin access control ${name}`);
  const created = await state.clients.cloudfront.send(
    new CreateOriginAccessControlCommand({
      OriginAccessControlConfig: {
        Name: name,
        OriginAccessControlOriginType: originType,
        SigningBehavior: "always",
        SigningProtocol: "sigv4",
      },
    }),
  );
  if (!created.OriginAccessControl?.Id) {
    throw new Error(`No origin access control ID returned for ${name}`);
  }
  return created.OriginAccessControl.Id;
}

interface EnsuredCertificate {
  certificateArn: string;
  records: ValidationRecord[];
  issued: boolean;
}

const REUSABLE_CERTIFICATE_STATUSES: readonly CertificateStatus[] = [
  "ISSUED",
  "PENDING_VALIDATION",
];

function recordsFromValidation(validation: DomainValidation[] | undefined): ValidationRecord[] {
  const records: ValidationRecord[] = [];
  for (const entry of validation ?? []) {
    const record = entry.ResourceRecord;
    if (record?.Name && record.Value) {
      records.push({ name: record.Name, value: record.Value });
    }
  }
  return records;
}

function coversDomains(certificate: CertificateDetail, domains: string[]): boolean {
  const names = new Set<string>([certificate.DomainName ?? ""]);
  for (const alt of certificate.SubjectAlternativeNames ?? []) {
    names.add(alt);
  }
  return domains.every((domain) => names.has(domain));
}

function toEnsuredCertificate(
  certificate: CertificateDetail | undefined,
  domains: string[],
): EnsuredCertificate | undefined {
  if (!certificate?.CertificateArn || !coversDomains(certificate, domains)) {
    return undefined;
  }
  if (
    certificate.Status === undefined ||
    !REUSABLE_CERTIFICATE_STATUSES.includes(certificate.Status)
  ) {
    return undefined;
  }
  return {
    certificateArn: certificate.CertificateArn,
    records: recordsFromValidation(certificate.DomainValidationOptions),
    issued: certificate.Status === "ISSUED",
  };
}

async function findReusableCertificate(
  state: DeployState,
  domains: string[],
): Promise<EnsuredCertificate | undefined> {
  const { acm } = state.clients;
  let nextToken: string | undefined;
  do {
    const listed = await acm.send(new ListCertificatesCommand({ NextToken: nextToken }));
    const candidates = (listed.CertificateSummaryList ?? []).filter(
      (summary) =>
        summary.DomainName === domains[0] &&
        summary.Status !== undefined &&
        REUSABLE_CERTIFICATE_STATUSES.includes(summary.Status),
    );
    const chosen = candidates.find((summary) => summary.Status === "ISSUED") ?? candidates[0];
    if (chosen?.CertificateArn) {
      const detail = await acm.send(
        new DescribeCertificateCommand({ CertificateArn: chosen.CertificateArn }),
      );
      const ensured = toEnsuredCertificate(detail.Certificate, domains);
      if (ensured) {
        return ensured;
      }
    }
    nextToken = listed.NextToken;
  } while (nextToken);
  return undefined;
}

async function ensureCertificate(
  state: DeployState,
  domains: string[],
): Promise<EnsuredCertificate> {
  const { acm } = state.clients;
  const reusable = await findReusableCertificate(state, domains);
  if (reusable) {
    state.log(`reusing ACM certificate for ${domains.join(", ")}`);
    await acm.send(
      new AddTagsToCertificateCommand({
        CertificateArn: reusable.certificateArn,
        Tags: deploymentTagList(),
      }),
    );
    return reusable;
  }

  state.log(`requesting ACM certificate for ${domains.join(", ")}`);
  const requested = await acm.send(
    new RequestCertificateCommand({
      DomainName: domains[0],
      SubjectAlternativeNames: domains.slice(1),
      ValidationMethod: "DNS",
      Tags: deploymentTagList(),
    }),
  );
  if (!requested.CertificateArn) {
    throw new Error(`ACM did not return a certificate ARN for ${domains[0]}`);
  }
  const detail = await acm.send(
    new DescribeCertificateCommand({ CertificateArn: requested.CertificateArn }),
  );
  return (
    toEnsuredCertificate(detail.Certificate, domains) ?? {
      certificateArn: requested.CertificateArn,
      records: [],
      issued: false,
    }
  );
}

async function validationRecordsFor(
  acm: ACMClient,
  certificateArn: string,
  attempts = 10,
  delayMs = 2000,
): Promise<ValidationRecord[]> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const detail = await acm.send(
      new DescribeCertificateCommand({ CertificateArn: certificateArn }),
    );
    const records = recordsFromValidation(detail.Certificate?.DomainValidationOptions);
    if (records.length > 0) {
      return records;
    }
    await sleep(delayMs);
  }
  return [];
}

export async function waitForCertificateIssued(
  acm: ACMClient,
  certificateArn: string,
  log: Logger,
  attempts = 80,
  delayMs = 15000,
): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const detail = await acm.send(
      new DescribeCertificateCommand({ CertificateArn: certificateArn }),
    );
    const status = detail.Certificate?.Status;
    if (status === "ISSUED") {
      return;
    }
    if (status === "FAILED" || status === "VALIDATION_TIMED_OUT" || status === "REVOKED") {
      throw new Error(`ACM certificate ${certificateArn} is ${status}`);
    }
    if (attempt === 0 || (attempt + 1) % 4 === 0) {
      log(`waiting for ACM certificate validation (${status ?? "PENDING"})`);
    }
    await sleep(delayMs);
  }
  throw new Error(
    `Timed out waiting for ACM certificate ${certificateArn}; re-run the deploy to continue once validation finishes`,
  );
}

interface FunctionStageInfo {
  eTag: string;
  status?: string;
}

async function describeFunctionStage(
  state: DeployState,
  name: string,
  stage: "DEVELOPMENT" | "LIVE",
): Promise<FunctionStageInfo | undefined> {
  try {
    const result = await state.clients.cloudfront.send(
      new DescribeFunctionCommand({ Name: name, Stage: stage }),
    );
    return { eTag: result.ETag ?? "", status: result.FunctionSummary?.Status };
  } catch (error) {
    if (isAwsError(error, "NoSuchFunctionExists")) {
      return undefined;
    }
    throw error;
  }
}

async function getFunctionCode(
  state: DeployState,
  name: string,
  stage: "DEVELOPMENT" | "LIVE",
): Promise<string | undefined> {
  const result = await state.clients.cloudfront.send(
    new GetCloudFrontFunctionCommand({ Name: name, Stage: stage }),
  );
  return result.FunctionCode ? Buffer.from(result.FunctionCode).toString("utf8") : undefined;
}

/**
 * LIVE CloudFront function statuses that mean publishing finished. A published function is
 * `UNASSOCIATED` until a distribution uses it, then moves to `ASSOCIATED`/`DEPLOYED`; it never
 * needs to reach `DEPLOYED` before the distribution is created.
 */
const LIVE_FUNCTION_READY_STATUSES = ["UNASSOCIATED", "ASSOCIATED", "DEPLOYED"] as const;

export function isLiveFunctionReady(status: string | undefined): boolean {
  return (
    status !== undefined && (LIVE_FUNCTION_READY_STATUSES as readonly string[]).includes(status)
  );
}

async function waitForFunctionStage(
  state: DeployState,
  name: string,
  stage: "DEVELOPMENT" | "LIVE",
  targets: string | readonly string[],
  attempts = 30,
): Promise<FunctionStageInfo> {
  const accepted = typeof targets === "string" ? [targets] : targets;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const info = await describeFunctionStage(state, name, stage);
    if (!info) {
      throw new Error(`CloudFront function ${name} disappeared`);
    }
    if (info.status !== undefined && accepted.includes(info.status)) {
      return info;
    }
    if (info.status === "INVALID") {
      throw new Error(`CloudFront function ${name} is invalid`);
    }
    await sleep(2000);
  }
  throw new Error(
    `Timed out waiting for CloudFront function ${name} (${stage}) to be ${accepted.join(" or ")}`,
  );
}

async function ensureRedirectFunction(state: DeployState): Promise<string> {
  const name = state.names.redirectFunction;
  const canonical = state.config.canonicalHost;
  const arn = `arn:aws:cloudfront::${state.accountId}:function/${name}`;
  const code = redirectFunctionCode(canonical);
  const config = {
    Comment: `${name}: redirect to ${canonical}`,
    Runtime: "cloudfront-js-2.0" as const,
  };

  const development = await describeFunctionStage(state, name, "DEVELOPMENT");
  let changed = false;
  if (!development) {
    state.log(`creating CloudFront redirect function ${name}`);
    await state.clients.cloudfront.send(
      new CreateCloudFrontFunctionCommand({
        Name: name,
        FunctionConfig: config,
        FunctionCode: Buffer.from(code, "utf8"),
      }),
    );
    changed = true;
  } else if ((await getFunctionCode(state, name, "DEVELOPMENT")) !== code) {
    state.log(`updating CloudFront redirect function ${name}`);
    await state.clients.cloudfront.send(
      new UpdateCloudFrontFunctionCommand({
        Name: name,
        IfMatch: development.eTag,
        FunctionConfig: config,
        FunctionCode: Buffer.from(code, "utf8"),
      }),
    );
    changed = true;
  }

  const live = await describeFunctionStage(state, name, "LIVE");
  if (changed || !live) {
    const unpublished = await waitForFunctionStage(state, name, "DEVELOPMENT", "UNPUBLISHED");
    state.log(`publishing CloudFront redirect function ${name}`);
    await state.clients.cloudfront.send(
      new PublishFunctionCommand({ Name: name, IfMatch: unpublished.eTag }),
    );
    await waitForFunctionStage(state, name, "LIVE", LIVE_FUNCTION_READY_STATUSES);
  }
  return arn;
}

interface ExistingDistribution {
  id: string;
  domainName: string;
  eTag?: string;
  config: DistributionConfig;
}

async function findDistribution(state: DeployState): Promise<ExistingDistribution | undefined> {
  const listed = await state.clients.cloudfront.send(new ListDistributionsCommand({}));
  const found = listed.DistributionList?.Items?.find(
    (item) => item.Comment === state.names.distributionComment,
  );
  if (!found?.Id) {
    return undefined;
  }
  const detail = await state.clients.cloudfront.send(new GetDistributionCommand({ Id: found.Id }));
  const distribution = detail.Distribution;
  if (!distribution?.Id || !distribution.DomainName || !distribution.DistributionConfig) {
    return undefined;
  }
  return {
    id: distribution.Id,
    domainName: distribution.DomainName,
    eTag: detail.ETag,
    config: distribution.DistributionConfig,
  };
}

async function waitForDistributionDeployed(
  state: DeployState,
  distributionId: string,
  attempts = 90,
  delayMs = 10000,
): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const detail = await state.clients.cloudfront.send(
      new GetDistributionCommand({ Id: distributionId }),
    );
    if (detail.Distribution?.Status === "Deployed") {
      return;
    }
    if (attempt === 0 || (attempt + 1) % 6 === 0) {
      state.log(`waiting for CloudFront distribution ${distributionId} to deploy`);
    }
    await sleep(delayMs);
  }
  throw new Error(`Timed out waiting for CloudFront distribution ${distributionId}`);
}

async function addInvokePermission(
  state: DeployState,
  functionName: string,
  statementId: string,
  principal: string,
  sourceArn: string,
  options: { functionUrl?: boolean } = {},
): Promise<void> {
  try {
    await state.clients.lambda.send(
      new AddPermissionCommand({
        FunctionName: functionName,
        StatementId: statementId,
        Action: options.functionUrl ? "lambda:InvokeFunctionUrl" : "lambda:InvokeFunction",
        Principal: principal,
        SourceArn: sourceArn,
        FunctionUrlAuthType: options.functionUrl ? "AWS_IAM" : undefined,
      }),
    );
  } catch (error) {
    if (!isAwsError(error, "ResourceConflictException")) {
      throw error;
    }
  }
}

async function updateFunctionEnvironment(
  state: DeployState,
  name: string,
  env: Record<string, string>,
): Promise<void> {
  await state.clients.lambda.send(
    new UpdateFunctionConfigurationCommand({
      FunctionName: name,
      Environment: { Variables: env },
    }),
  );
  await waitForLambda(state, name);
}

async function uploadDirectory(
  state: DeployState,
  localDir: string,
  prefix: string,
): Promise<void> {
  if (!existsSync(localDir)) {
    return;
  }
  state.log(`uploading ${localDir} to s3://${state.names.assetsBucket}/${prefix}`);
  const walk = async (dir: string): Promise<void> => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      const key = `${prefix}/${relative(localDir, full).split(sep).join("/")}`;
      const immutable = key.includes("/_next/static/");
      await state.clients.s3.send(
        new PutObjectCommand({
          Bucket: state.names.assetsBucket,
          Key: key,
          Body: readFileSync(full),
          ContentType: contentTypeFor(full),
          CacheControl: immutable ? "public, max-age=31536000, immutable" : undefined,
        }),
      );
    }
  };
  await walk(localDir);
}

async function ensureRevalidationEventSource(
  state: DeployState,
  functionName: string,
  queueArn: string,
): Promise<void> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    try {
      await state.clients.lambda.send(
        new CreateEventSourceMappingCommand({
          FunctionName: functionName,
          EventSourceArn: queueArn,
          BatchSize: 1,
          Enabled: true,
        }),
      );
      return;
    } catch (error) {
      if (isAwsError(error, "ResourceConflictException")) {
        return;
      }
      const message = error instanceof Error ? error.message : "";
      if (!message.includes("does not have permissions to call ReceiveMessage") || attempt === 14) {
        throw error;
      }
      state.log("waiting for the revalidation role permissions to propagate");
      await sleep(2000);
    }
  }
}

function runBuild(config: WebsiteDeployConfig, log: Logger): void {
  const websiteRoot = dirname(config.openNextDir);
  const repoRoot = join(websiteRoot, "..", "..");
  log(`building website Lambda bundle with NEXT_PUBLIC_SITE_URL=${config.siteUrl}`);
  execFileSync("npm", ["run", "build:lambda", "--workspace=@provisionless/website"], {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_SITE_URL: config.siteUrl },
  });
}

function logDryRun(config: WebsiteDeployConfig, output: OpenNextOutput, log: Logger): void {
  const accountId = config.accountId ?? "000000000000";
  const names = websiteResourceNames(accountId);
  const certDomains = [config.canonicalHost, config.alternateHost];

  log("dry run: no AWS or Cloudflare changes will be made");
  log(`site URL: ${config.siteUrl}`);
  log(
    `domain: ${config.domain}; canonical: ${config.canonicalHost}; redirect: ${config.alternateHost} -> ${config.canonicalHost}`,
  );
  log(
    `AWS region: ${config.region}; account: ${config.accountId ?? "<resolved from AWS credentials>"}`,
  );
  log(
    `would ensure S3 bucket ${names.assetsBucket} and upload .open-next/assets and .open-next/cache`,
  );
  log(`would ensure DynamoDB tag cache table ${names.tagCacheTable}`);
  log(`would ensure SQS queues ${names.revalidationQueue} and ${names.revalidationDlq}`);
  log(
    `would deploy Lambda functions ${names.serverFunction}, ${names.imageFunction}, and ${names.revalidationFunction} behind IAM-authenticated Function URLs`,
  );
  log(
    `would request/reuse ACM certificate in us-east-1 for ${certDomains.join(", ")} and write Cloudflare DNS validation CNAME records`,
  );
  log(
    `would ensure CloudFront redirect function ${names.redirectFunction} (${config.alternateHost} -> ${config.canonicalHost})`,
  );
  log(
    `would create or update CloudFront distribution "${names.distributionComment}" with aliases ${certDomains.join(", ")} and ${output.behaviors.length} cache behaviors`,
  );
  log(
    `would upsert DNS-only Cloudflare CNAME records for ${certDomains.join(", ")} pointing at the CloudFront distribution in zone ${config.domain}${config.cloudflareZoneId ? ` (${config.cloudflareZoneId})` : ""}`,
  );
  log(`deployed URL would be ${config.siteUrl}`);
}

async function runDeploy(
  config: WebsiteDeployConfig,
  output: OpenNextOutput,
  log: Logger,
): Promise<DeployResult> {
  const clients = createClients(config.region);
  const accountId = await resolveAccountId(config, clients);
  const names = websiteResourceNames(accountId);
  const cloudflare = new CloudflareDns(config.cloudflareToken ?? "");
  const zoneId = config.cloudflareZoneId ?? (await cloudflare.findZoneId(config.domain));

  const state: DeployState = {
    config,
    region: config.region,
    accountId,
    openNextDir: config.openNextDir,
    names,
    clients,
    cloudflare,
    zoneId,
    log,
  };

  log(`deploying website for ${config.domain} into AWS account ${accountId} (${config.region})`);
  await ensureBucket(state);
  await ensureTagCacheTable(state);
  const queueUrl = await ensureRevalidationQueue(state);
  const queueAttributes = await clients.sqs.send(
    new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ["QueueArn"] }),
  );
  const queueArn = queueAttributes.Attributes?.QueueArn;
  if (!queueArn) {
    throw new Error("Could not resolve the revalidation queue ARN");
  }

  const roleArn = await ensureLambdaRole(state);
  const commonEnv: Record<string, string> = {
    NODE_ENV: "production",
    NEXT_PUBLIC_SITE_URL: config.siteUrl,
    ...analyticsLambdaEnvironment(),
    ...verificationLambdaEnvironment(),
    CACHE_BUCKET_NAME: names.assetsBucket,
    CACHE_BUCKET_REGION: config.region,
    CACHE_DYNAMO_TABLE: names.tagCacheTable,
    REVALIDATION_QUEUE_URL: queueUrl,
    REVALIDATION_QUEUE_REGION: config.region,
    BUCKET_NAME: names.assetsBucket,
    BUCKET_KEY_PREFIX: "_assets",
    BUCKET_REGION: config.region,
  };

  await deployLambdaFunction(state, {
    name: names.serverFunction,
    roleArn,
    zip: zipDirectory(bundleDir(config.openNextDir, output.origins.default.bundle)),
    handler: output.origins.default.handler,
    description: "Provisionless website (SSR)",
    env: commonEnv,
    memorySize: 1024,
    timeout: 30,
  });
  await deployLambdaFunction(state, {
    name: names.imageFunction,
    roleArn,
    zip: zipDirectory(bundleDir(config.openNextDir, output.origins.imageOptimizer.bundle)),
    handler: output.origins.imageOptimizer.handler,
    description: "Provisionless website (image optimization)",
    env: commonEnv,
    memorySize: 1536,
    timeout: 30,
  });
  const revalidationBundle = output.additionalProps?.revalidationFunction;
  if (revalidationBundle) {
    await deployLambdaFunction(state, {
      name: names.revalidationFunction,
      roleArn,
      zip: zipDirectory(bundleDir(config.openNextDir, revalidationBundle.bundle)),
      handler: revalidationBundle.handler,
      description: "Provisionless website (revalidation)",
      env: commonEnv,
      memorySize: 1024,
      timeout: 30,
    });
  }

  const serverUrl = await ensureFunctionUrl(state, names.serverFunction);
  const imageUrl = await ensureFunctionUrl(state, names.imageFunction);
  const s3OacId = await ensureOriginAccessControl(state, names.s3Oac, "s3");
  const lambdaOacId = await ensureOriginAccessControl(state, names.lambdaOac, "lambda");
  const origins = buildOrigins(
    `${names.assetsBucket}.s3.${config.region}.amazonaws.com`,
    s3OacId,
    new URL(serverUrl).host,
    new URL(imageUrl).host,
    lambdaOacId,
  );

  const certDomains = [config.canonicalHost, config.alternateHost];
  const certificate = await ensureCertificate(state, certDomains);
  if (!certificate.issued) {
    const validationRecords =
      certificate.records.length > 0
        ? certificate.records
        : await validationRecordsFor(clients.acm, certificate.certificateArn);
    if (validationRecords.length === 0) {
      throw new Error(
        `ACM certificate ${certificate.certificateArn} has no DNS validation records yet; re-run the deploy`,
      );
    }
    log(`writing ACM DNS validation records to Cloudflare zone ${config.domain}`);
    await cloudflare.ensureValidationRecords(zoneId, validationRecords);
    await waitForCertificateIssued(clients.acm, certificate.certificateArn, log);
  }

  const redirectFunctionArn = await ensureRedirectFunction(state);
  const domainConfig = {
    canonicalHost: config.canonicalHost,
    names: certDomains,
    certificateArn: certificate.certificateArn,
    redirectFunctionArn,
  };

  const existing = await findDistribution(state);
  let distributionId: string;
  let distributionDomain: string;
  const distributionComment = names.distributionComment;

  if (existing) {
    log("updating CloudFront distribution");
    const desired = buildWebsiteDistributionConfig(
      output,
      origins,
      existing.config.CallerReference ?? `${distributionComment}-${Date.now()}`,
      distributionComment,
      domainConfig,
    );
    const mergedOrigins = (desired.Origins?.Items ?? []).map((origin) => ({
      ...existing.config.Origins?.Items?.find((prior) => prior.Id === origin.Id),
      ...origin,
    }));
    const mergedBehaviors = (desired.CacheBehaviors?.Items ?? []).map((behavior) => ({
      ...existing.config.CacheBehaviors?.Items?.find(
        (prior) => prior.PathPattern === behavior.PathPattern,
      ),
      ...behavior,
    }));
    const updated = await clients.cloudfront.send(
      new UpdateDistributionCommand({
        Id: existing.id,
        IfMatch: existing.eTag,
        DistributionConfig: {
          ...existing.config,
          Comment: distributionComment,
          Enabled: true,
          HttpVersion: "http2and3",
          PriceClass: "PriceClass_100",
          Aliases: desired.Aliases,
          ViewerCertificate: viewerCertificateForUpdate(
            desired.ViewerCertificate,
            existing.config.ViewerCertificate,
          ),
          Origins: { Quantity: mergedOrigins.length, Items: mergedOrigins },
          DefaultCacheBehavior: {
            ...existing.config.DefaultCacheBehavior,
            ...desired.DefaultCacheBehavior,
          } as DefaultCacheBehavior,
          CacheBehaviors: {
            Quantity: mergedBehaviors.length,
            Items: mergedBehaviors,
          },
        },
      }),
    );
    distributionId = existing.id;
    distributionDomain = updated.Distribution?.DomainName ?? existing.domainName;
    await clients.cloudfront.send(
      new CloudFrontTagResourceCommand({
        Resource: `arn:aws:cloudfront::${accountId}:distribution/${existing.id}`,
        Tags: cloudFrontTagSet(),
      }),
    );
  } else {
    log("creating CloudFront distribution");
    const created = await clients.cloudfront.send(
      new CreateDistributionWithTagsCommand({
        DistributionConfigWithTags: {
          DistributionConfig: buildWebsiteDistributionConfig(
            output,
            origins,
            `${distributionComment}-${Date.now()}`,
            distributionComment,
            domainConfig,
          ),
          Tags: cloudFrontTagSet(),
        },
      }),
    );
    if (!created.Distribution?.Id || !created.Distribution.DomainName) {
      throw new Error("CloudFront did not return a distribution id and domain name");
    }
    distributionId = created.Distribution.Id;
    distributionDomain = created.Distribution.DomainName;
  }

  log(`upserting Cloudflare CNAME records for ${certDomains.join(", ")}`);
  await cloudflare.ensureSiteRecords(zoneId, certDomains, distributionDomain);

  const distributionArn = `arn:aws:cloudfront::${accountId}:distribution/${distributionId}`;
  await putRolePolicy(state, [
    {
      Effect: "Allow",
      Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      Resource: `arn:aws:s3:::${names.assetsBucket}/*`,
    },
    { Effect: "Allow", Action: ["s3:ListBucket"], Resource: `arn:aws:s3:::${names.assetsBucket}` },
    {
      Effect: "Allow",
      Action: [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:BatchWriteItem",
      ],
      Resource: [
        `arn:aws:dynamodb:${config.region}:${accountId}:table/${names.tagCacheTable}`,
        `arn:aws:dynamodb:${config.region}:${accountId}:table/${names.tagCacheTable}/index/*`,
      ],
    },
    {
      Effect: "Allow",
      Action: [
        "sqs:SendMessage",
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage",
        "sqs:GetQueueAttributes",
      ],
      Resource: queueArn,
    },
    {
      Effect: "Allow",
      Action: ["cloudfront:CreateInvalidation"],
      Resource: distributionArn,
    },
  ]);

  await clients.s3.send(
    new PutBucketPolicyCommand({
      Bucket: names.assetsBucket,
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "AllowCloudFrontRead",
            Effect: "Allow",
            Principal: { Service: "cloudfront.amazonaws.com" },
            Action: "s3:GetObject",
            Resource: `arn:aws:s3:::${names.assetsBucket}/*`,
            Condition: { StringEquals: { "AWS:SourceArn": distributionArn } },
          },
        ],
      }),
    }),
  );

  for (const [name, label] of [
    [names.serverFunction, "server"],
    [names.imageFunction, "image"],
  ] as const) {
    await addInvokePermission(
      state,
      name,
      `cloudfront-url-${label}-${distributionId}`,
      "cloudfront.amazonaws.com",
      distributionArn,
      { functionUrl: true },
    );
    await addInvokePermission(
      state,
      name,
      `cloudfront-fn-${label}-${distributionId}`,
      "cloudfront.amazonaws.com",
      distributionArn,
    );
  }
  await updateFunctionEnvironment(state, names.serverFunction, {
    ...commonEnv,
    CLOUDFRONT_DISTRIBUTION_ID: distributionId,
  });

  await uploadDirectory(state, join(config.openNextDir, "assets"), "_assets");
  await uploadDirectory(state, join(config.openNextDir, "cache"), "_cache");
  if (revalidationBundle) {
    await ensureRevalidationEventSource(state, names.revalidationFunction, queueArn);
  }

  await waitForDistributionDeployed(state, distributionId);
  log(`website deployed: ${config.siteUrl} (distribution ${distributionId})`);
  return { url: config.siteUrl, distributionId, distributionDomain };
}

/**
 * Deploys the Provisionless marketing website using the local OpenNext build output and existing
 * AWS/Cloudflare credentials. In dry-run mode it validates the configuration and build manifest
 * without calling AWS or Cloudflare.
 */
export async function deployWebsite(
  config: WebsiteDeployConfig,
  log: Logger = (message) => {
    process.stdout.write(`[website] ${message}\n`);
  },
): Promise<DeployResult | { url: string; dryRun: true }> {
  if (!config.dryRun && !config.skipBuild) {
    runBuild(config, log);
  }
  const output = readOpenNextOutput(config.openNextDir);
  if (config.dryRun) {
    logDryRun(config, output, log);
    return { url: config.siteUrl, dryRun: true };
  }
  return runDeploy(config, output, log);
}
