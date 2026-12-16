# Website deployment

The marketing and documentation site (`packages/website`, `@provisionless/website`) is deployed
separately from the Provisionless CLI-managed stack: the CLI ships the API and admin app, while the
website has its own repeatable AWS infrastructure and Cloudflare DNS. This lets the public site ship
independently of the product packages.

The deployment is a small TypeScript program under `packages/website/infra/` that uses the AWS SDK.
It builds the site with [OpenNext](https://opennext.js.org/aws) and provisions the same shape as the
admin site: a Lambda Function URL origin and S3 static assets behind CloudFront, with ACM and
Cloudflare DNS wired in.

## What gets provisioned

All resources are tagged `provisionless:managed=true` and `provisionless:app=provisionless-website`.

| Resource                | Name                                                                                                | Notes                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| S3 assets bucket        | `provisionless-website-assets-<account-id>`                                                         | Static assets under `_assets/`, OpenNext cache under `_cache/`                                   |
| Lambda role             | `provisionless-website-lambda-role`                                                                 | Basic execution plus S3, DynamoDB, SQS, and invalidation access                                  |
| Lambda functions        | `provisionless-website-server`, `provisionless-website-image`, `provisionless-website-revalidation` | arm64, Node.js 22, IAM-authenticated Function URLs                                               |
| DynamoDB tag cache      | `provisionless-website-tag-cache`                                                                   | OpenNext tag cache with the `revalidate` index                                                   |
| SQS FIFO queues         | `provisionless-website-revalidation.fifo`, `provisionless-website-revalidation-dlq.fifo`            | Revalidation queue with DLQ after 5 receives                                                     |
| ACM certificate         | requested in `us-east-1` for the canonical and alternate hosts                                      | DNS-validated through Cloudflare; reused on later deploys                                        |
| CloudFront function     | `provisionless-website-redirect`                                                                    | 301 from the alternate host to the canonical host                                                |
| CloudFront distribution | comment `provisionless-website`                                                                     | Aliases for both hosts, OpenNext cache behaviors, ACM certificate, security headers from Next.js |
| Cloudflare DNS          | CNAMEs for the canonical and alternate hosts                                                        | DNS-only (proxying off) pointing at the CloudFront domain                                        |

The deploy also writes the ACM validation CNAMEs to Cloudflare and waits for the certificate to be
issued and the distribution to reach `Deployed`.

## Parameters

The deploy is parameterized by domain, canonical host, AWS account, and AWS region.

| Option                      | Environment fallback               | Purpose                                                                                                      |
| --------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `--domain <host>`           | `WEBSITE_DOMAIN`                   | Domain and Cloudflare zone, e.g. `provisionless.dev`                                                         |
| `--canonical-host <host>`   | `WEBSITE_CANONICAL_HOST`           | Host that serves the site: `<domain>` or `www.<domain>`; defaults to the domain                              |
| `--region <region>`         | `AWS_REGION`, `WEBSITE_AWS_REGION` | Region for Lambda, S3, DynamoDB, and SQS; defaults to `us-east-1`. CloudFront and ACM always use `us-east-1` |
| `--account-id <id>`         | `WEBSITE_AWS_ACCOUNT_ID`           | Optional guard: deploy fails if the AWS credentials belong to a different account                            |
| `--cloudflare-zone-id <id>` | `CLOUDFLARE_ZONE_ID`               | Optional zone id; looked up from the domain using the token when omitted                                     |
| `--dry-run`                 | —                                  | Print the plan without changing AWS or DNS; needs no credentials                                             |
| `--skip-build`              | —                                  | Deploy using the existing `packages/website/.open-next` output                                               |

The alternate host is derived automatically: an apex canonical host redirects `www.<domain>`, and a
`www.<domain>` canonical host redirects the apex. The build receives
`NEXT_PUBLIC_SITE_URL=https://<canonical-host>` so canonical URLs and metadata match the deployment.

## One-time AWS setup

The workflow authenticates to AWS with GitHub OIDC; there are no AWS access keys in the repository.
If the account already has the GitHub OIDC provider from the end-to-end deploy setup, reuse it.
Otherwise create it once per account:

```bash
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
```

Create the website deploy role with the `main` branch subject for this repository. This repository
uses immutable OIDC subject claims; check the prefix rather than guessing:

```bash
gh api repos/davematias/provisionless/actions/oidc/customization/sub --jq .sub_claim_prefix
# repo:davematias@743771/provisionless@1363276808
```

`trust-policy.json` (replace `<account-id>` and use the prefix reported above; if the API reports
`"use_immutable_subject": false`, use `repo:davematias/provisionless` instead):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<account-id>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:davematias@743771/provisionless@1363276808:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

Attach `PowerUserAccess` (it covers CloudFront, ACM, Lambda, S3, DynamoDB, SQS, and STS), then add
the inline policy for the narrow IAM operations the deploy performs — creating and maintaining only
`provisionless-website-lambda-role` and passing it to Lambda:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ManageWebsiteLambdaRole",
      "Effect": "Allow",
      "Action": [
        "iam:GetRole",
        "iam:CreateRole",
        "iam:TagRole",
        "iam:AttachRolePolicy",
        "iam:PutRolePolicy"
      ],
      "Resource": "arn:aws:iam::<account-id>:role/provisionless-website-lambda-role"
    },
    {
      "Sid": "PassWebsiteLambdaRoleToLambda",
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": "arn:aws:iam::<account-id>:role/provisionless-website-lambda-role",
      "Condition": {
        "StringEquals": { "iam:PassedToService": "lambda.amazonaws.com" }
      }
    }
  ]
}
```

```bash
aws iam create-role \
  --role-name provisionless-website-deploy \
  --assume-role-policy-document file://trust-policy.json
aws iam attach-role-policy \
  --role-name provisionless-website-deploy \
  --policy-arn arn:aws:iam::aws:policy/PowerUserAccess
aws iam put-role-policy \
  --role-name provisionless-website-deploy \
  --policy-name website-deploy \
  --policy-document file://website-deploy-policy.json
```

The deploy creates real resources that stay in the account; there is no teardown command. Choose the
production AWS account and region deliberately and attach a budget alert.

## Domain, DNS, and certificate

1. Buy the domain through Cloudflare Registrar (or point an existing domain's nameservers at
   Cloudflare) so `provisionless.dev` is an **Active** zone in Cloudflare.
2. Remove any parking A/AAAA/CNAME records on the apex or `www` that conflict with the site; the
   deploy replaces conflicting A/AAAA/CNAME records on the canonical and alternate hosts.
3. Create a Cloudflare API token at **My Profile → API Tokens → Create Custom Token** with:
   - **Zone → Zone → Read**
   - **Zone → DNS → Edit**
   - Zone Resources: include only the `provisionless.dev` zone.
4. Store the token as the repository secret (it is never committed):

   ```bash
   gh secret set CLOUDFLARE_API_TOKEN --repo davematias/provisionless
   ```

5. Configure the repository variables:

   ```bash
   gh variable set WEBSITE_DOMAIN --repo davematias/provisionless --body provisionless.dev
   gh variable set WEBSITE_CANONICAL_HOST --repo davematias/provisionless --body provisionless.dev
   gh variable set WEBSITE_AWS_REGION --repo davematias/provisionless --body us-east-1
   gh variable set WEBSITE_AWS_ROLE_ARN --repo davematias/provisionless \
     --body arn:aws:iam::<account-id>:role/provisionless-website-deploy
   ```

   Optionally set `WEBSITE_GA_MEASUREMENT_ID` to a GA4 measurement ID (`G-XXXXXXXXXX`) to enable
   consent-gated analytics; leave it unset to keep the site analytics-free. See
   [Analytics](#analytics-ga4) below.

   Optionally set `WEBSITE_GOOGLE_SITE_VERIFICATION` and/or `WEBSITE_BING_SITE_VERIFICATION` to the
   HTML-tag verification tokens from Google Search Console and Bing Webmaster Tools. The workflow
   passes them to the build and the website Lambdas, which render the corresponding
   `google-site-verification` / `msvalidate.01` meta tags. See [SEO](#seo) below.

The deploy requests an ACM certificate in `us-east-1` covering the canonical and alternate hosts,
writes the validation CNAMEs to Cloudflare, waits for issuance, then creates the CloudFront
distribution and points both hosts at it with DNS-only (grey cloud) CNAME records. Proxying stays
off so CloudFront handles TLS and the canonical-host redirect.

Only the apex and `www` (or `www` and apex) are managed by this deployment. Other subdomains — for
example an API, admin app, or personal site on the same domain — are separate deployments: point
them at their own CloudFront distribution or API Gateway custom domain using DNS-only records and
their own ACM certificates.

### Supplying the domain later

No code changes are needed if the domain changes or is purchased later: set `WEBSITE_DOMAIN`,
`WEBSITE_CANONICAL_HOST`, and (if needed) `WEBSITE_AWS_REGION` to the new values, then run the
workflow. The site is rebuilt with the new `NEXT_PUBLIC_SITE_URL`, a certificate is requested for the
new hosts, and Cloudflare records are upserted in the new zone. The old zone's records and
certificate are not deleted automatically.

## SEO

### What the site generates

- **`/sitemap.xml`** lists the landing page and every Fumadocs docs page using the canonical
  `NEXT_PUBLIC_SITE_URL` (for example `https://provisionless.dev/` and
  `https://provisionless.dev/docs/...`).
- **`/robots.txt`** allows crawling in production and references `https://provisionless.dev/sitemap.xml`.
  Outside a production HTTPS build (development, tests, or a localhost build) it disallows all
  crawling, and page metadata is marked `noindex`.
- **Canonical and social metadata**: every landing/docs page has a canonical URL, a unique title
  and description, complete Open Graph metadata (`og:title`, `og:description`, `og:url`, `og:type`,
  `og:image`, `og:site_name`), and Twitter card metadata, all resolved against the production site
  URL. Docs pages use `article` Open Graph type.
- **JSON-LD**: the landing page renders `Organization`, `WebSite`, and `SoftwareApplication`
  nodes; every docs page renders an `Article` and a `BreadcrumbList` reflecting Home → Documentation
  → page.
- **404 responses** are marked `noindex` by Next.js and covered by the live verifier.
- **Docs headings** keep one `h1` per page (the page title) with section headings beneath it.

The site root and docs metadata live in `src/lib/seo.ts`; routes are `src/app/sitemap.ts` and
`src/app/robots.ts`. The deployment script passes `NEXT_PUBLIC_SITE_URL`, verification tokens, and
the GA measurement ID into the website Lambda environment so server-rendered responses use the
production URL and tokens instead of build-time defaults.

### Search Console and Bing Webmaster verification

The verification meta tags are configured through public environment variables / repository
variables (they are not secrets):

```bash
gh variable set WEBSITE_GOOGLE_SITE_VERIFICATION --repo davematias/provisionless --body <token>
gh variable set WEBSITE_BING_SITE_VERIFICATION --repo davematias/provisionless --body <token>
```

The workflow maps them to `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` and
`NEXT_PUBLIC_BING_SITE_VERIFICATION` for the build, live verifier, and Lambdas. For a manual
deploy, export the same variables before running `npm run website:deploy`. Leaving them unset is
fine; the meta tags are simply omitted.

1. **Google Search Console**: add a URL-prefix property for `https://provisionless.dev` (or a
   Domain property via DNS). Choose **HTML tag** verification, copy only the `content` value from
   the tag, and store it as `WEBSITE_GOOGLE_SITE_VERIFICATION`. Redeploy, then click **Verify**.
2. **Bing Webmaster Tools**: add `https://provisionless.dev` (you can import from Search Console).
   Choose **HTML meta tag** verification, copy the `content` value into
   `WEBSITE_BING_SITE_VERIFICATION`, redeploy, and click **Verify**.
3. Submit `https://provisionless.dev/sitemap.xml` in both Search Console (Sitemaps) and Bing
   Webmaster Tools (Sitemaps). Verification and sitemap submission are completed once the live
   domain has the tokens deployed and the property shows as verified.

### Live verification

`npm run verify:aws --workspace=@provisionless/website -- --domain provisionless.dev --canonical-host provisionless.dev`
now also checks `sitemap.xml`, `robots.txt`, canonical links, unique titles/descriptions, Open
Graph/Twitter fields, JSON-LD types, docs heading hierarchy, 404 `noindex`, and any configured
verification meta tags. To check a local production build while still expecting the production
URLs, pass `--fetch-url http://localhost:3100` with the same `NEXT_PUBLIC_SITE_URL` and SEO env
values used for the build:

```bash
NEXT_PUBLIC_SITE_URL=https://provisionless.dev npm run build --workspace=@provisionless/website
npm run start --workspace=@provisionless/website -- -p 3100 &
npm run verify:aws --workspace=@provisionless/website -- \
  --domain provisionless.dev --canonical-host provisionless.dev --fetch-url http://localhost:3100
```

## Analytics (GA4)

Analytics is off by default and only loads after explicit visitor consent. It is enabled only when
both conditions hold at build time:

- `NEXT_PUBLIC_GA_MEASUREMENT_ID` is set to a valid GA4 measurement ID (`G-XXXXXXXXXX`), and
- `NODE_ENV` is `production`.

Local development (`next dev`), unit tests, and builds without the variable are inert: no GA script
is requested, no analytics cookies are set, no Google network requests are made, and the CSP does not
include Google origins.

### Setup

1. Create a GA4 property and web data stream for `https://provisionless.dev` in Google Analytics.
2. In the stream's **Enhanced measurement** settings, turn off **Page changes based on browser history events** (the site sends its own `page_view` on route changes, so leaving it on can double-count). Optionally turn off **Outbound clicks** too if you only want the custom `outbound_github_click` event.
3. Copy the **Measurement ID** (`G-...`) from **Admin → Data streams → your stream**.
4. Store it as a repository variable so the deploy workflow passes it to the build and live
   verifier:

   ```bash
   gh variable set WEBSITE_GA_MEASUREMENT_ID --repo davematias/provisionless --body G-XXXXXXXXXX
   ```

5. Run **Actions → Deploy website** on `main`. The workflow exports
   `NEXT_PUBLIC_GA_MEASUREMENT_ID` to the build and verification steps.

For a manual deploy, export the same variable before building or deploying:

```bash
export NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
npm run website:deploy -- --domain provisionless.dev --canonical-host provisionless.dev --region us-east-1
```

To disable analytics again, unset the variable (or delete the repository variable) and redeploy.

### Consent and privacy behavior

- First-time visitors see an **Analytics cookies** banner with **Accept analytics** and
  **Reject analytics**. Nothing Google-related loads before acceptance.
- The choice is persisted in `localStorage` under `provisionless-analytics-consent` (`granted` or
  `denied`). The footer's **Cookie settings** button reopens the banner so visitors can change their
  mind at any time.
- Accepting injects `https://www.googletagmanager.com/gtag/js?id=...` and configures GA4 with
  `send_page_view: false`, `allow_google_signals: false`, and
  `allow_ad_personalization_signals: false`.
- Rejecting — or changing from accepted to rejected — sets Google's `ga-disable-<ID>` flag, updates
  consent mode to denied, and removes `_ga*` cookies. No measurement requests are sent before
  consent.
- GA4 first-party cookies may be set by Google only after acceptance. The consent preference itself
  is stored locally, not in a cookie.

### Events tracked

- `page_view` on the initial landing/docs page and on every client-side route change, with
  `page_location`, `page_path`, and `page_title`.
- `outbound_github_click` for any link to `github.com` (including links without data attributes);
  explicit links add `cta_location`.
- `docs_cta_click` for Docs CTAs marked with `data-analytics-event="docs_cta_click"` (header,
  landing hero, and footer), with `link_url`, `link_text`, and `cta_location`.

### CSP

When analytics is enabled, the Content-Security-Policy keeps its existing restrictions and adds only
the required Google origins:

- `script-src`: `https://*.googletagmanager.com`
- `img-src`: `https://*.google-analytics.com`, `https://*.googletagmanager.com`
- `connect-src`: `https://*.google-analytics.com`, `https://*.analytics.google.com`,
  `https://*.googletagmanager.com`

No `https:` wildcard, doubleclick, or ad-network origins are allowed. When the measurement ID is
unset, those origins are absent from the policy. The live verifier expects the matching policy based
on `NEXT_PUBLIC_GA_MEASUREMENT_ID` in its environment, so the workflow's verification step stays in
sync with the build.

### Inspecting GA4

- **Realtime:** GA4 **Reports → Realtime** shows active users and events within seconds. Accept
  consent on the live site, visit `/`, navigate to `/docs` and a docs page, and click a GitHub and a
  Docs CTA.
- **DebugView:** install the **Google Analytics Debugger** Chrome extension (or use Tag Assistant)
  for `https://provisionless.dev`, then open **Admin → Data display → DebugView**. Page views and
  `outbound_github_click` / `docs_cta_click` events appear with their parameters.
- Development mode intentionally does not enable analytics. To test locally with a real ID, build
  and start the production server:

  ```bash
  NEXT_PUBLIC_SITE_URL=http://localhost:3000 NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX \
    npm run build --workspace=@provisionless/website
  npm run start --workspace=@provisionless/website
  ```

- Clicks are only sent when consent is `granted` and the GA4 property is set to receive them; if
  events do not appear, confirm the measurement ID, consent state, and that no content blocker is
  blocking `googletagmanager.com`.

## Deploying

### From GitHub Actions (recommended)

Workflow: `.github/workflows/deploy-website.yml`.

1. Go to **Actions → Deploy website → Run workflow**.
2. Choose the **main** branch. The job refuses to deploy from any other branch.
3. Optionally override `domain`, `canonical_host`, or `region` for this run; empty inputs fall back
   to the `WEBSITE_*` repository variables.

The job validates the configuration, installs dependencies, assumes `WEBSITE_AWS_ROLE_ARN` through
OIDC, builds the OpenNext bundle with `NEXT_PUBLIC_SITE_URL=https://<canonical-host>`, deploys the
site, and runs the live verification. It only runs on `workflow_dispatch`; it never runs on pull
requests or forks, so the Cloudflare token is not exposed to untrusted code. To roll back, revert the
change on `main` and run the workflow again.

### Manually from a checkout

Configure AWS credentials with permission to deploy into the target account (for example
`AWS_PROFILE`), export `CLOUDFLARE_API_TOKEN`, and from the repository root:

```bash
npm ci
npm run website:deploy -- \
  --domain provisionless.dev \
  --canonical-host provisionless.dev \
  --region us-east-1
```

The script builds the site with `NEXT_PUBLIC_SITE_URL=https://<canonical-host>` before deploying
unless `--skip-build` is passed. To build and deploy as separate steps:

```bash
NEXT_PUBLIC_SITE_URL=https://provisionless.dev npm run build:lambda --workspace=@provisionless/website
npm run website:deploy -- \
  --domain provisionless.dev --canonical-host provisionless.dev --region us-east-1 --skip-build
```

The account id is resolved from the AWS credentials; pass `--account-id <id>` to assert the expected
account, and `--cloudflare-zone-id <id>` to skip the zone lookup.

## Verification

A local dry-run builds the expected resource plan from the OpenNext manifest without calling AWS or
Cloudflare:

```bash
npm run build:lambda --workspace=@provisionless/website
npm run website:deploy -- \
  --domain provisionless.dev --canonical-host provisionless.dev --region us-east-1 \
  --account-id 123456789012 --dry-run --skip-build
```

Live verification checks over HTTPS that:

- `/`, `/docs`, `/docs/getting-started`, and `/api/search?query=serverless` return `200` with a
  non-empty body (and JSON for search),
- every response carries the security headers configured in `packages/website/src/lib/security-headers.ts`
  (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`,
  `Strict-Transport-Security`, `Permissions-Policy`),
- `https://www.<domain>/` and `https://www.<domain>/docs?from=alternate` return a `301` to the same
  path and query on the canonical host.

```bash
npm run website:verify -- \
  --domain provisionless.dev --canonical-host provisionless.dev --wait-seconds 180
```

The deploy workflow runs the same checks after deploying. `--wait-seconds` retries failed checks for
DNS/edge propagation after a fresh distribution. To verify a local server instead, pass
`--url http://localhost:3000` (the alternate-host redirect checks are skipped unless a domain is
also given).

## Retry and rollback

The deployment is idempotent and safe to re-run:

- Existing buckets, roles, DynamoDB tables, queues, and CloudFront functions/distributions are
  reused and updated in place; the CloudFront distribution is matched by its `provisionless-website`
  comment.
- An issued or pending ACM certificate for the same host pair is reused and its validation records
  are re-applied. If certificate validation or a distribution update is still in progress, re-run the
  workflow or command; it continues from the existing resources.
- Cloudflare records are upserted by host, so repeated runs do not create duplicates.
- If a run fails partway through, fix the reported error (permissions, token scope, conflicting DNS
  records) and run it again. Nothing needs to be cleaned up first.

To roll back, revert the offending commit on `main` (or check out the previous good commit locally)
and run the deploy again. Lambda code, static assets, and the distribution configuration are updated
in place; the previous deployment stays live until the update completes. Old hashed static assets in
S3 remain in the bucket but are unreferenced by the new build.
