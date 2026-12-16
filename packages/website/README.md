# @provisionless/website

The Provisionless marketing website, built with [Next.js](https://nextjs.org) (App Router) and
styled with the shared [`@provisionless/design-system`](../design-system) package.

## Local development

From the repository root:

```bash
npm run dev --workspace=@provisionless/website
```

The site runs at http://localhost:3000. The landing page is at `/` and the documentation is at
`/docs`.

## Documentation

The documentation section is built with [Fumadocs](https://fumadocs.dev) in the same Next.js app as
the landing page. It uses Fumadocs MDX as the content source and shares the design system tokens,
theme, and components with the rest of the site.

- MDX content lives in `content/docs`; navigation is configured in `content/docs/meta.json`.
- `src/lib/source.ts` defines the Fumadocs content collection for `/docs`.
- `src/app/docs/layout.tsx` renders the docs layout and `src/app/docs/[[...slug]]/page.tsx` renders
  each page.
- `src/app/api/search/route.ts` serves full-text search for the docs; the search dialog is available
  from the docs sidebar and with `Cmd/Ctrl+K`.
- The root layout wraps the site in Fumadocs' provider for search and links, while the design
  system's theme provider stays in control of light/dark mode.
- LLM-friendly files are generated from the docs collection: `/llms.txt` is the index,
  `/llms-full.txt` contains every page, and each page is served as Markdown at its `.md` URL (for
  example `/docs/getting-started.md`). Docs pages expose matching copy-Markdown and view/open-in-AI
  actions.

Syntax highlighting and navigation are provided by Fumadocs UI. Fumadocs theme tokens are mapped to
the design system's semantic colors in `src/app/globals.css`.

## Security headers

`next.config.ts` sends a baseline set of browser security headers on every route: a
Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` (with
`frame-ancestors` in the policy), `Strict-Transport-Security`, and `Permissions-Policy`.

The policy allows inline scripts and styles because the App Router bootstraps with inline scripts and
the design system theme script runs before hydration; a nonce-based policy would force every page to
render dynamically. Development adds the eval and websocket sources Next.js needs. The definitions
live in `src/lib/security-headers.ts` and are covered by unit tests.

## Configuration

| Variable                               | Default                 | Purpose                                                                    |
| -------------------------------------- | ----------------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | `http://localhost:3000` | Canonical site URL, used for metadata and links.                           |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`        | unset                   | GA4 measurement ID (`G-XXXXXXXXXX`). Enables analytics in production only. |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | unset                   | Google Search Console HTML-tag verification token.                         |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION`   | unset                   | Bing Webmaster Tools `msvalidate.01` verification token.                   |

Set it at build time so absolute URLs and social metadata point at the deployed domain:

```bash
NEXT_PUBLIC_SITE_URL=https://provisionless.dev npm run build --workspace=@provisionless/website
```

## SEO

The site generates `/sitemap.xml` (landing page plus every docs page) and `/robots.txt` (allows
crawling and references the sitemap in production; disallows all crawling in development, tests, and
localhost builds). Every landing/docs page has a canonical URL, unique title and description,
complete Open Graph/Twitter metadata, and JSON-LD: `Organization`, `WebSite`, and
`SoftwareApplication` on the landing page, and `Article` plus `BreadcrumbList` on docs pages.
Outside production, page metadata is `noindex`; 404 responses are `noindex`.

The pure generators live in `src/lib/seo.ts`; `src/app/sitemap.ts`, `src/app/robots.ts`, and
`src/components/json-ld.tsx` wire them into Next.js. `src/app/docs/[[...slug]]/page.tsx` builds
per-page docs metadata and structured data, and the root layout renders optional Search Console /
Bing verification meta tags from `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` and
`NEXT_PUBLIC_BING_SITE_VERIFICATION`. The deploy script forwards those variables and
`NEXT_PUBLIC_SITE_URL` to the website Lambda environment. See
[docs/website-deployment.md](../../docs/website-deployment.md#seo) for Search Console/Bing setup
and live verification.

## Analytics

GA4 is opt-in and consent-gated. Analytics is enabled only when `NEXT_PUBLIC_GA_MEASUREMENT_ID` is a
valid `G-...` ID and the app runs with `NODE_ENV=production`; local development, tests, and builds
without the variable load no GA script, set no cookies, and make no Google requests. With analytics
enabled, the CSP adds only the required Google Tag Manager (`*.googletagmanager.com`) and Google
Analytics (`*.google-analytics.com`, `*.analytics.google.com`) origins.

On first visit a banner lets visitors **Accept analytics** or **Reject analytics**. The choice is
stored in `localStorage` under `provisionless-analytics-consent`; the footer's **Cookie settings**
button reopens the banner to change it. GA4's `gtag.js` is injected only after acceptance, with the
automatic pageview disabled so the site sends `page_view` on the initial load and on every
client-side route change. Outbound GitHub links send `outbound_github_click`, and Docs CTAs marked
with `data-analytics-event="docs_cta_click"` send `docs_cta_click` with `link_url`, `link_text`, and
`cta_location` parameters. Rejecting or withdrawing consent sets Google's opt-out flag, updates
consent mode to denied, and deletes `_ga*` cookies.

Set the variable at build time for production, for example:

```bash
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX npm run build:lambda --workspace=@provisionless/website
```

For deployment variables, consent/privacy notes, and GA4 Realtime/DebugView inspection, see
[docs/website-deployment.md](../../docs/website-deployment.md).

## Build

```bash
npm run build --workspace=@provisionless/website
```

## AWS Lambda deployment

Deployment of the website is **not** managed by the `provisionless` CLI; it is done separately
(manually or from CI) so the marketing site can ship independently of the API and admin.

The site is packaged for Lambda with [OpenNext](https://opennext.js.org/aws) and deployed by the
infrastructure script under `infra/`, which provisions the Lambda functions, S3 assets, DynamoDB tag
cache, SQS revalidation queue, CloudFront distribution, ACM certificate, and Cloudflare DNS records
behind the site.

```bash
NEXT_PUBLIC_SITE_URL=https://provisionless.dev npm run build:lambda --workspace=@provisionless/website
npm run deploy:aws --workspace=@provisionless/website -- \
  --domain provisionless.dev --canonical-host provisionless.dev --region us-east-1 --skip-build
```

The deployment is parameterized by domain, canonical host, and AWS account/region, and the
`Deploy website` workflow runs it manually from `main`. See
[docs/website-deployment.md](../../docs/website-deployment.md) for AWS and Cloudflare prerequisites,
environment variables, dry-run and live verification commands, and retry/rollback guidance.

### Domain configuration

`--domain` and `--canonical-host` control the Cloudflare zone, ACM certificate hosts, CloudFront
aliases, and the `NEXT_PUBLIC_SITE_URL` build value. The alternate host (`<domain>` or
`www.<domain>`) is redirected to the canonical host automatically; the two must match so canonical
URLs resolve to the deployed site.
