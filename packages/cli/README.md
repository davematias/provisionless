# @provisionless/cli

Deploy the Provisionless API and admin website to AWS with a single command.

## Install

```bash
npm install -g @provisionless/cli
provisionless --version
```

The package is a single bundled entry point and includes everything it needs; deploy artifacts are
downloaded and cached separately for each release. CLI releases follow the Provisionless release
train: the `@provisionless/cli` version and `provisionless-vX.Y.Z` release tags stay in sync with
the monorepo release version, and each CLI release ships matching admin and API deploy artifacts.

### Migrating from `provisionless`

The npm package was renamed from `provisionless` to `@provisionless/cli`. The `provisionless`
command, `provisionless-vX.Y.Z` release tags, and deploy artifact names are unchanged. If you have
the old package installed globally, uninstall it before installing the scoped package so the
`provisionless` binary is not left pointing at the old package:

```bash
npm uninstall -g provisionless
npm install -g @provisionless/cli
provisionless --version
```

The old `provisionless` package is deprecated and receives no further versions, but its last
published version remains installable.

## Usage

Deploy without installing anything globally:

```bash
npx @provisionless/cli deploy
```

Options:

- `--region <region>` — AWS region to deploy into (defaults to `AWS_REGION` or `us-east-1`).
- `--prefix <prefix>` — app prefix used to name resources; prompted when omitted.
- `--media-bucket <name>` — media bucket name (prompted when omitted); the app prefix is prepended.
- `--email-from <address>` — verified SES sender address used for password reset emails; when omitted
  the API logs reset links instead of sending mail. Saved in `.provisionless`.
- `--alarm-email <address>` — email address subscribed to the deployment's CloudWatch alarm topic;
  when omitted the alarms are created without an email subscriber. Saved in `.provisionless`. SNS
  sends a confirmation email that must be accepted before notifications arrive.
- `--admin-domain <domain>` / `--api-domain <domain>` — custom domains for the admin site and API
  (prompted when omitted; leave blank to deploy without a custom domain).
- `--hosted-zone <id-or-name>` — Route 53 hosted zone used to create DNS records automatically;
  without a DNS provider the CLI prints the records to add yourself.
- `--cloudflare-zone <zone-name-or-id>` — Cloudflare zone used to create DNS records automatically
  for admin/API domains inside that zone. Requires `CLOUDFLARE_API_TOKEN` in the environment with
  `Zone:Read` and `DNS:Edit`; cannot be combined with `--hosted-zone`. Saved in `.provisionless`
  (the token is never saved).
- `--no-domains` — skip custom-domain configuration entirely and deploy without domains; useful for
  non-interactive runs (scripts and CI) when you do not want custom domains.
- `--no-admin` — deploy only the API, media bucket, and users tables; skip the admin site,
  CloudFront, and its Lambdas. Useful for API-only installations and for environments where
  CloudFront is unavailable.
- `--log-retention <days>` — days to keep Lambda logs (default `30`; saved in `.provisionless`).
  CloudWatch Logs only accepts specific values such as 1, 7, 14, 30, 60, 90, 180, and 365.
- `--lambda-memory <mb>` — memory in megabytes applied to every deployed Lambda function (whole
  number from 128 to 10240; saved in `.provisionless`). Without it, each function keeps its own
  default: 1024 MB for the API, admin server, and revalidation, and 1536 MB for image optimisation.
  New AWS accounts with reduced Lambda memory quotas need this to deploy below the account cap.
- `--api-log-level <level>` — API request log level: `debug`, `info`, `warn`, `error`, or `silent`
  (default `info`; saved in `.provisionless`). `warn` logs 4xx and 5xx responses and `error` logs
  only 5xx responses.
- `--test-user-username <username>` / `--test-user-password <password>` /
  `--test-user-email <email>` — supply the test user's credentials and email address
  non-interactively (prompted when omitted).
- `--preflight` — check the caller's IAM permissions with IAM policy simulation before provisioning;
  with `--dry-run` it performs only the check.
- `--dry-run` — report what would be created or updated without changing AWS.

### Permission preflight

Check the caller's permissions before any resource is created:

```bash
provisionless deploy --preflight
provisionless deploy --preflight --dry-run   # check only, no provisioning
```

The check calls `iam:SimulatePrincipalPolicy` with the deploy's action inventory and reports denied
actions grouped by service, including the evaluated resource. A denial exits non-zero before any
resource is created or changed. For an assumed role, the CLI resolves the underlying role ARN with
`iam:GetRole`; the check cannot simulate the account root user or federated users.

The preflight is advisory. It checks identity policies and SCPs, but not resource policies, service
quotas, region opt-in, SES sandbox status, or permissions for resource IDs that do not exist yet.
The preflight itself needs `iam:SimulatePrincipalPolicy`, plus `iam:GetRole` for assumed-role
sessions.

For least privilege, run Provisionless under a **dedicated IAM user or role** that has only the
permissions it needs, rather than a broad administrator or the account root user.

### List deployments

Discover every Provisionless deployment in the account, without a local `.provisionless` file:

```bash
provisionless list
provisionless list --region eu-west-1
provisionless list --region us-east-1,eu-west-1 --json
```

The command searches all enabled regions by default, or the comma-separated `--region` list, and
reports the prefix, region, admin URL, API URL, and health. Health comes from AWS state: `healthy`
when the CloudFront distribution is deployed and the API default stage exists, `deploying` while
CloudFront is updating, and `degraded` otherwise. `--json` prints a machine-readable array.

### Inspect a deployment

```bash
provisionless status --prefix acme
provisionless status --prefix acme --region eu-west-1
provisionless status --prefix acme --json
provisionless status --prefix acme --no-check
```

`status` lists the tagged resources, URLs, and health for one deployment. By default it also probes
the admin URL and the API `/openapi.json` with a short timeout and reports whether they respond;
`--no-check` skips the probes. If the prefix exists in multiple regions, pass `--region`.

Both commands are read-only. They need permission to read resource tags and the tagged services; see
[docs/deployments.md](../../docs/deployments.md#discovering-deployments).

### Undeploy

Remove everything a deployment created:

```bash
npx @provisionless/cli undeploy
```

The CLI reads the app prefix from `.provisionless` (or `--prefix`) and asks whether to keep data
(S3 objects and DynamoDB tables) before deleting anything. Use `--keep-data` / `--no-keep-data` to
answer up front, `--yes` to skip the confirmation, and `--dry-run` to see what would be removed.
Lambda CloudWatch logs are **kept by default** because they can be important for troubleshooting;
pass `--delete-logs` to remove them (with `--yes`, logs stay unless you pass it). The API Gateway
access log group is always removed with the rest of the deployment.

Domain resources recorded in `.provisionless` are removed too: the API Gateway custom domain and its
mappings, the Route 53 alias and ACM-validation records for the managed admin/API domains (the CLI only
deletes records it created, never unrelated records in the zone), the CloudFront redirect function, and
the ACM certificates (ACM keeps deleted certificates recoverable for 7 days). Certificates still in use
during a teardown are reported so a later undeploy can remove them. Cloudflare DNS records created
with `--cloudflare-zone` are **not** deleted by `undeploy`; remove them in Cloudflare if needed.

### Help

```bash
npx @provisionless/cli help
npx @provisionless/cli help deploy
npx @provisionless/cli help --json
```

Every command documents its purpose, options, examples, prerequisites, and the AWS resources it
manages. `--json` prints the same information machine-readably for agents and tooling.

### Region

The region comes from `--region`, otherwise from the saved `.provisionless` config, otherwise
`AWS_REGION`, otherwise an interactive prompt. The resolved region is saved for later runs.

### Custom domains

Set `--admin-domain` and/or `--api-domain` to serve the admin site and API on your own domains. If a
`--hosted-zone` is given, DNS records are created in Route 53 automatically; if `--cloudflare-zone` is
given, DNS records are created in Cloudflare automatically (see [Cloudflare DNS](#cloudflare-dns));
otherwise the CLI prints the records to add. The domains, hosted zone, and Cloudflare zone are saved in
`.provisionless` and offered for reuse. Leave the prompts blank to deploy without custom domains.

`--hosted-zone` and `--cloudflare-zone` cannot be combined. Passing either flag switches to that
provider and clears the other provider saved previously; `--no-domains` cannot be combined with
domains or any DNS provider flag.

### Cloudflare DNS

To let the CLI manage DNS in Cloudflare:

1. Create a Cloudflare API token scoped to the zone(s) containing your admin and API domains, with
   **Zone → Zone → Read** and **Zone → DNS → Edit** permissions (Zone Resources limited to the zone).
2. Export it in the environment. It is read only from `CLOUDFLARE_API_TOKEN`, is never accepted as a
   CLI argument, is never written to `.provisionless`, and is redacted from error messages:
   ```bash
   export CLOUDFLARE_API_TOKEN=...
   provisionless deploy \
     --admin-domain admin.example.com \
     --api-domain api.example.com \
     --cloudflare-zone example.com
   ```
3. `--cloudflare-zone` accepts a zone name (for example `example.com`) or a 32-character Cloudflare
   zone id. The zone must be active. Every managed host — the admin canonical name, its `www`/apex
   sibling, and the API domain — must be inside that zone; deploy validates this before provisioning
   and fails if a domain is outside it.

With a Cloudflare zone configured, deploy:

- creates or updates the ACM DNS validation CNAMEs for the admin and API certificates in Cloudflare,
  waits for both certificates to be issued, and builds the admin/API custom domains in the same run;
- creates or updates **DNS-only (unproxied)** CNAME records for the admin canonical and `www`/apex
  hostnames pointing at the CloudFront distribution, and for the API domain pointing at the API
  Gateway regional custom-domain target;
- leaves other record types (TXT, MX, etc.) alone. On the managed admin/API hostnames a conflicting
  A/AAAA/CNAME record is replaced by the required DNS-only CNAME; an ACM validation host with a
  conflicting non-CNAME record fails with a clear error instead of replacing it.

`--dry-run` prints the planned Cloudflare operations without requiring the token or making Cloudflare
API calls. `undeploy` deletes AWS resources and Route 53 records but leaves Cloudflare DNS records in
place; remove them manually if you want to clean up the zone.

For the admin site, the domain is attached to the CloudFront distribution together with its certificate.
When the admin domain is an apex (for example `example.com`) its `www` variant is attached too (and the
other way around for a `www` domain): both names are aliased to the distribution, and requests for the
non-canonical name are redirected (HTTP 301) to the configured admin domain. Re-running deploy updates
the distribution and DNS idempotently. If the certificate is not issued yet, the deploy
continues with the default CloudFront domain and prints guidance; re-run deploy once the certificate is
issued to attach the domain.

For the API domain, the CLI creates an API Gateway regional custom domain with the certificate from the
deployment region and maps it to the API's default stage, then reports `https://<api-domain>` as the API
URL. A matching custom domain and mapping are reused, and a changed certificate is updated in place.
Unlike the admin domain, the API domain is served alone (no apex/www pairing). If the API certificate is
not issued yet, the deploy keeps the generated `execute-api` URL and prints guidance.

### Certificates

For each configured domain the CLI requests an ACM certificate (or reuses an existing one for the
same domains): the admin certificate is created in `us-east-1`, which CloudFront requires, and the API
certificate in the deployment region. The admin certificate also covers the `www`/apex sibling that is
aliased to the distribution. When a `--hosted-zone` or `--cloudflare-zone` is configured, the CLI
creates the DNS validation records in that provider and waits for the certificate to be issued.
Without a DNS provider, it prints the CNAME records to add and tells you how to continue once they
are validated. Certificate ARNs are saved in `.provisionless` so later deploy steps can reference them.

Pass `--no-domains` to skip custom-domain configuration entirely, so a deploy runs unattended without
prompting. Saved domains are ignored for that run but are left in `.provisionless`, so a later deploy
without the flag can still reuse them.

### App prefix and saved config

Deployments are namespaced by an app prefix. When `--prefix` is not passed, the CLI prompts for one
and saves it (with other deployment settings) to a local `.provisionless` file in the current project
directory (the repository root inside a source checkout). On later runs it offers to reuse the saved
prefix. The file can contain `adminDomain`, `apiDomain`, `hostedZone` or `cloudflareZone`, certificate
ARNs, and a generated JWT secret; it never contains the Cloudflare API token. `.provisionless` is
gitignored and must never be committed.

### Media bucket

The CLI provisions an S3 bucket for uploaded media (images, video, and so on) in the deployment's
region. It prompts for the bucket name and prepends the app prefix (for example, prefix `demo` and
name `media` create `demo-media`). The resolved name is saved in `.provisionless` and passed to the
deployed API as `MEDIA_BUCKET_NAME`. Re-running deploy reuses the existing bucket.

### Test user

After a successful deploy the CLI asks for a username, password, and email address and seeds exactly
one admin test user into the deployed users table, then prints the credentials so you can log in
immediately. The email address is used by password reset emails.

### Password reset email

Pass `--email-from no-reply@example.com` to send password reset emails through Amazon SES. The CLI
creates (or reuses) the SES identity for that address, grants the API permission to send from it, and
passes `EMAIL_FROM_ADDRESS` plus the deployed admin URL to the API so reset links point at the right
site. The address is saved in `.provisionless` and reused by later deploys.

SES starts in the sandbox: every sender and every recipient must be verified before mail is
delivered. Verify the sending address using the email SES sends when the identity is created (or in
the SES console), and verify test recipients too. Request production access in SES before relying on
reset emails for real users.

Without `--email-from` the API uses a logging provider: reset links are written to the API logs
instead of being emailed, which keeps the flow usable in local development. Users need an email
address for SES delivery; users created before email was required log a warning until one is set.
Undeploy leaves SES identities in place because they can be shared with other applications.

### Alarms and notifications

Each deployment gets an SNS topic named `<prefix>-alarms` and CloudWatch alarms that publish to it:

| Alarm                               | Fires when                                                     |
| ----------------------------------- | -------------------------------------------------------------- |
| `<prefix>-api-5xx`                  | API Gateway returns at least one 5XX response in 5 minutes.    |
| `<prefix>-lambda-errors-<label>`    | A Lambda reports at least one error in 5 minutes.              |
| `<prefix>-lambda-throttles-<label>` | A Lambda is throttled at least once in 5 minutes.              |
| `<prefix>-revalidation-queue-age`   | The oldest revalidation message is at least 5 minutes old.     |
| `<prefix>-revalidation-dlq-depth`   | The revalidation dead-letter queue holds one or more messages. |
| `<prefix>-log-ingestion`            | The deployment log groups ingest at least 1 GiB in one day.    |

`<label>` is `api`, `admin-server`, `admin-image`, or `admin-revalidation`. Pass
`--alarm-email ops@example.com` to subscribe an address; AWS sends a confirmation email that must be
accepted before notifications are delivered. Redeploying updates the alarms in place and does not
duplicate the topic or subscription.

The revalidation queue moves a message to its dead-letter queue after **5 failed receives**. Both
queues are FIFO and tagged with the deployment. The dead-letter queue captures the message instead of
silently dropping it, and the `<prefix>-revalidation-dlq-depth` alarm fires as soon as it is non-empty.

Silence an alarm in the CloudWatch console or change its threshold there; a later deploy reapplies
the documented defaults. To stop email notifications without removing the alarms, unsubscribe from
the topic in SNS. `undeploy` deletes the deployment alarms and topic, including its subscriptions.

Every alarm costs a small monthly charge, and the log-ingestion alarm is a guardrail rather than a
budget. For cross-service spend protection, create an AWS Budget with an alert in `us-east-1` (Budgets
is a global service); it covers services this CLI does not provision.

Deploy also creates or replaces a CloudWatch dashboard named `<prefix>-dashboard` with API requests,
4xx/5xx counts and latency; Lambda invocations, errors, duration, and throttles; revalidation queue
age and dead-letter depth; and DynamoDB throttles. The console URL is printed after deploy.
Redeploying replaces the dashboard contents without creating a duplicate, and `undeploy` deletes it.

### Logs

The API writes one JSON line per request with a request id, method, matched route, status, and
duration; it never includes bodies, cookies, tokens, or reset links. Set `--api-log-level` to
`debug`, `info`, `warn`, `error`, or `silent`; the default is `info`.

The API Gateway stage writes JSON access logs to `/aws/apigateway/<prefix>-api/access` with 14-day
retention. Access entries include the request id, method, route, status, latency, and response
length, but no headers or bodies.

`deploy` builds the API bundle and the admin website (with
[OpenNext](https://opennext.js.org/aws)) when it runs from a source checkout; outside a checkout it
downloads the prebuilt artifacts for its version instead. Either way it provisions:

- **API** — a Lambda function behind an API Gateway HTTP API, plus DynamoDB tables for users,
  password reset tokens, content types, and content entries.
- **Admin** — an S3 bucket (static assets and incremental cache), a DynamoDB tag cache, a FIFO
  revalidation queue with a FIFO dead-letter queue, three Lambda functions (SSR, image optimization,
  and revalidation), and a CloudFront distribution in front of the Lambda and S3 origins.
- **Alarms** — an SNS notification topic, CloudWatch alarms for API 5xx responses, Lambda errors and
  throttles, revalidation queue age and dead-letter depth, and daily log ingestion, plus a
  per-deployment CloudWatch dashboard.

It uses the standard AWS credential chain. The caller must be allowed to manage IAM, Lambda,
API Gateway, S3, DynamoDB, SQS, SNS, CloudWatch, and CloudFront. Running it again updates the
existing resources in place.

### Deploy artifacts

Deploying needs two build outputs: the admin OpenNext bundle and the API Lambda package. In a
Provisionless source checkout the CLI builds them locally. Anywhere else it downloads the artifacts
for its own version from the matching GitHub release, verifies their SHA-256 checksums, and caches
them, so `npx @provisionless/cli deploy` works from an empty directory.

- `PROVISIONLESS_CACHE_DIR` overrides the cache location (by default the OS user cache directory,
  for example `~/Library/Caches/provisionless` on macOS).
- `PROVISIONLESS_RELEASE_BASE_URL` points artifact downloads at another release mirror.

See [docs/releases.md](../../docs/releases.md#deploy-artifacts) for the asset names, checksum
metadata, cache layout, and release workflow.

### Resource tags

Every taggable resource `deploy` creates or adopts is tagged with `provisionless:managed=true` and
`provisionless:app=<prefix>`. The tags let AWS tooling and future CLI commands find a deployment
without the local `.provisionless` file. See [docs/deployments.md](../../docs/deployments.md) for the
schema, taggable resources, non-taggable exceptions, and required tagging permissions.

## Local development

Run the CLI from source without building or publishing:

```bash
node --experimental-strip-types packages/cli/src/index.ts deploy --dry-run
```

Or build and run the compiled entry point:

```bash
npm run build --workspace=@provisionless/cli
node packages/cli/dist/index.js deploy
```

## Development

```bash
npm run build --workspace=@provisionless/cli
npm test --workspace=@provisionless/cli
```
