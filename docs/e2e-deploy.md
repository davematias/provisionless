# End-to-end release gate

Unit and integration tests never provision AWS infrastructure, so a release can still break on
deploy steps that only fail against real AWS: IAM policy propagation, CloudFront distribution
changes, DynamoDB table activation, or a CLI that cannot find the deploy artifacts it needs. The
end-to-end gate closes that gap by deploying the upcoming CLI into a dedicated AWS test account,
checking the running API and admin site, and deleting the stack again.

The workflow is `.github/workflows/e2e-deploy.yml`.

## When it runs

| Trigger                                           | Behaviour                                                                                                               |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Pull request from `release-please--*` (same repo) | Waits for approval in the `e2e-deploy` environment, then deploys, verifies, tears down, and reports the required check. |
| Manual dispatch                                   | Same job, for a deliberate check or a retry on an allowed branch.                                                       |
| Any other pull request                            | Only the gate runs; it reports success without deploying.                                                               |
| Fork pull request or another branch               | The deploy job cannot obtain AWS credentials; the environment only allows the refs below.                               |

The workflow has two jobs. `Deploy and verify` does the real work, waits for approval in the
`e2e-deploy` environment, and only runs for release pull requests and manual dispatches.
`End-to-end deploy` is the required check: it runs on every pull
request, passes when there is nothing to deploy, and fails when the deploy job failed or was
cancelled. GitHub rulesets cannot require a check only for pull requests from certain branches, so
the gate always runs rather than relying on a skipped job.

## What the deploy job does

1. Checks out the pull request commit, installs dependencies, and builds the CLI.
2. Builds the admin and API deploy artifacts from that commit and serves them from
   `http://127.0.0.1:8765`, so the CLI proves it can consume the releases it ships.
3. Packs the CLI, installs the tarball in an empty temporary project, and confirms the binary runs
   outside a source checkout.
4. Deploys into the test account with a unique `pv-e2e-<run>-<attempt>` prefix,
   `--no-domains`, and `--no-admin`, which keeps the run free of DNS, certificate, and CloudFront
   setup.
5. Verifies the deployed API serves `/openapi.json` and the seeded test user can sign in.
6. Always runs `provisionless undeploy --no-keep-data --delete-logs`, then fails if any Lambda
   function or log group, S3 bucket, DynamoDB table, SQS queue, SNS topic, API Gateway API, IAM
   role, CloudFront distribution, or tagged deployment with the run prefix remains.

The gate deploys the API only. AWS requires new accounts to contact support before they can create
CloudFront distributions, which blocks the admin half of a deploy, so the job verifies the API until
that restriction is lifted. Once the account can create CloudFront distributions, remove
`--no-admin` and restore the admin checks (CSP, API origin, client assets).

The deploy runs with `--lambda-memory 512` because new AWS accounts get a reduced Lambda memory
quota, and the gate must work in a fresh test account. The API test does not need more. If the
account has the standard quota, raise or drop the override.

The deploy job has a 90-minute timeout and a per-commit concurrency group, and every run uses its
own prefix, so overlapping runs cannot collide. Keying the group by commit SHA matters because a
release run can wait indefinitely for approval: without the SHA, an abandoned approval on an older
commit would hold the branch's concurrency slot and block every newer run. Reject stale deployments;
they cannot deploy until someone approves them.

## One-time setup

### Dedicated AWS account

Use a separate account with no production data. Attach a budget alert, keep the account's root
credentials out of CI, and do not deploy anything else there. The gate creates and deletes real
resources, and its role can use most AWS services within the account, so an isolated account keeps a
misconfigured run or a failed teardown from affecting anything else.

Choose a region close to the repository's runners (for example `us-west-2`) and record the account
ID and region.

### GitHub OIDC provider and role

Create the GitHub OIDC provider in the test account (once per account):

```bash
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
```

Create a role that only the `e2e-deploy` environment can assume. The `sub` condition uses the
environment claim, so it does not matter whether the job came from a pull request or a manual
dispatch, and no other branch or repository can assume it:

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
          "token.actions.githubusercontent.com:sub": "repo:davematias@743771/provisionless@1363276808:environment:e2e-deploy"
        }
      }
    }
  ]
}
```

That subject contains the owner and repository IDs because this repository uses immutable OIDC
subject claims, which GitHub enables for newer repositories. Check the exact prefix rather than
guessing:

```bash
gh api repos/davematias/provisionless/actions/oidc/customization/sub --jq .sub_claim_prefix
```

The `sub` is that prefix plus `:environment:e2e-deploy`. If the API reports
`"use_immutable_subject": false`, the classic prefix is `repo:davematias/provisionless` instead.
A mismatched subject fails with `Not authorized to perform sts:AssumeRoleWithWebIdentity`, because
STS cannot tell which part of the condition is wrong.

Create the role with a one-time administrative identity, then delete that identity's access key. The
role itself does not need administrator access. Attach `PowerUserAccess`, which covers every service
the deploy, discovery, and teardown paths use, then add an inline policy for the IAM operations the
CLI performs. The inline policy is limited to the roles this run creates (`pv-e2e-*`), so the role
cannot modify itself, create IAM users or access keys, or touch anything else in the account:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ManageDeploymentRoles",
      "Effect": "Allow",
      "Action": [
        "iam:GetRole",
        "iam:CreateRole",
        "iam:DeleteRole",
        "iam:AttachRolePolicy",
        "iam:DetachRolePolicy",
        "iam:PutRolePolicy",
        "iam:DeleteRolePolicy",
        "iam:TagRole"
      ],
      "Resource": "arn:aws:iam::<account-id>:role/pv-e2e-*"
    },
    {
      "Sid": "PassDeploymentRolesToLambda",
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": "arn:aws:iam::<account-id>:role/pv-e2e-*",
      "Condition": {
        "StringEquals": { "iam:PassedToService": "lambda.amazonaws.com" }
      }
    }
  ]
}
```

`PowerUserAccess` includes `iam:ListRoles`, which the leftover check needs. The gate passes
`--region` to `provisionless list`, so it never calls `account:ListRegions`, which
`PowerUserAccess` excludes.

```bash
aws iam create-role \
  --role-name provisionless-e2e \
  --assume-role-policy-document file://trust-policy.json
aws iam attach-role-policy \
  --role-name provisionless-e2e \
  --policy-arn arn:aws:iam::aws:policy/PowerUserAccess
aws iam put-role-policy \
  --role-name provisionless-e2e \
  --policy-name deployment-roles \
  --policy-document file://deployment-roles-policy.json
```

This policy is maintained by hand. `provisionless deploy --preflight` only simulates deploy-time
actions, not teardown or discovery, so it cannot prove the policy complete. If a release gate run
fails on `AccessDenied`, add the missing action to the inline policy (or replace `PowerUserAccess`
if the gap is outside it) rather than reverting to administrator access.

The identity that runs these commands only creates the provider and role, so it can be narrow too:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "iam:CreateOpenIDConnectProvider",
        "iam:GetOpenIDConnectProvider",
        "iam:DeleteOpenIDConnectProvider"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "iam:CreateRole",
        "iam:GetRole",
        "iam:DeleteRole",
        "iam:AttachRolePolicy",
        "iam:DetachRolePolicy",
        "iam:PutRolePolicy",
        "iam:DeleteRolePolicy",
        "iam:TagRole"
      ],
      "Resource": "arn:aws:iam::<account-id>:role/provisionless-e2e"
    }
  ]
}
```

Delete that identity's access key once the role exists. The workflow never uses it; it assumes
`provisionless-e2e` through OIDC.

### GitHub environment

The job runs in the `e2e-deploy` environment. Only that environment issues the OIDC credentials, and
its branch policy limits which refs may use it. It also requires a reviewer, so a release pull
request queues the deployment instead of starting it; approve the deployment when you are ready to
pay for a run. Until it is approved and finishes, the required check stays pending and the release
cannot merge.

```bash
reviewer_id="$(gh api users/davematias --jq .id)"

gh api -X PUT repos/davematias/provisionless/environments/e2e-deploy --input - <<JSON
{
  "reviewers": [{ "type": "User", "id": ${reviewer_id} }],
  "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true }
}
JSON

gh variable set AWS_E2E_ROLE_ARN --repo davematias/provisionless --env e2e-deploy \
  --body arn:aws:iam::<account-id>:role/provisionless-e2e
gh variable set AWS_E2E_REGION --repo davematias/provisionless --env e2e-deploy \
  --body us-west-2

gh api -X POST repos/davematias/provisionless/environments/e2e-deploy/deployment-branch-policies \
  -f name=main -f type=branch
gh api -X POST repos/davematias/provisionless/environments/e2e-deploy/deployment-branch-policies \
  -f name='release-please--*' -f type=branch
gh api -X POST repos/davematias/provisionless/environments/e2e-deploy/deployment-branch-policies \
  -f name='refs/pull/*/merge' -f type=branch
```

For `pull_request` events, GitHub evaluates environment branch policies against
`refs/pull/<number>/merge`, not the head branch name, so the `refs/pull/*/merge` policy is required
or every release pull request is rejected before any step runs. The job's own `if` still limits
execution to same-repository pull requests from branches starting with `release-please--`, and fork
pull requests never reach the environment, so they cannot obtain credentials. No environment
secrets are needed; the role ARN and region are variables.

### Required check

Add `End-to-end deploy` to the `main checks` ruleset (Settings → Rules → `main checks` → Require
status checks → add the check). See [repository-settings.md](repository-settings.md) for the full
list and how to change it. If the job name in the workflow changes, update the ruleset in the same
change.

## Running it manually

```bash
gh workflow run e2e-deploy.yml --ref main
gh run watch
```

Manual dispatches are limited to `main` by the environment's branch policy. They use the same
teardown and leftover checks, so a failed run still cleans up after itself.

## Runtime and cost

Expect roughly 30–50 minutes: most of that is `npm ci`, the admin build, the first CloudFront
distribution rollout, and waiting for CloudFront to disable during teardown (up to 20 minutes).
The stack is deleted at the end, so there is no idle cost between runs. A typical run costs well
under US$1 in the test account, dominated by CloudFront, Lambda, and CloudWatch usage; GitHub-hosted
minutes are free for this public repository. Set a budget alert in the test account anyway.

## Troubleshooting

- **The job fails before deploying.** Check that `AWS_E2E_ROLE_ARN` and `AWS_E2E_REGION` are set on
  the `e2e-deploy` environment, and that the role's trust policy uses the subject from
  `gh api repos/davematias/provisionless/actions/oidc/customization/sub --jq .sub_claim_prefix`
  followed by `:environment:e2e-deploy`.
- **`Could not assume role` on a branch or dispatch.** The environment branch policy rejected the
  ref. Manual dispatches must target `main`; pull requests must come from `release-please--*`
  branches in this repository.
- **Artifact download failures.** The job serves the freshly built assets from localhost and points
  `PROVISIONLESS_RELEASE_BASE_URL` at that server. Look for the artifact build step output and the
  local server log.
- **Leftover resources.** The teardown step retries the leftover check for up to ten minutes, then
  fails with the resource names. CloudWatch Logs can lag after a deletion; undeploy also deletes
  Lambda log groups last so a late log event cannot recreate one. Run `provisionless undeploy --prefix pv-e2e-<run>-<attempt>
--no-keep-data --delete-logs` with the same credentials, or delete the named resources by hand.
- **`NotSignedUp` or `SubscriptionRequiredException` on every service.** The AWS account exists but
  its sign-up is not complete, so no service is usable yet. This is account-level, not IAM: confirm
  the management account has a valid payment method for member accounts, complete the new account's
  contact and email verification, and allow time for activation. A dedicated standalone account
  usually activates immediately.
- **CloudFront deletion is slow.** CloudFront distributions must finish disabling before they can be
  deleted. The job waits, within its timeout; do not cancel a run that is waiting on this step.
