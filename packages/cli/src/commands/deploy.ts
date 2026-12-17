import type { Command } from "commander";

import { formatCommandHelp } from "../cli/help.ts";
import { COMMAND_HELP } from "../cli/metadata.ts";
import { deploy } from "../deploy/deploy.ts";

export function registerDeployCommand(program: Command): void {
  program
    .command("deploy")
    .description(COMMAND_HELP.deploy?.summary ?? "Provision the Provisionless stack on AWS.")
    .option("-r, --region <region>", "AWS region (prompted when omitted)")
    .option("-p, --prefix <prefix>", "App prefix used to name resources (prompted when omitted)")
    .option("--media-bucket <name>", "Media bucket name (prompted when omitted)")
    .option(
      "--email-from <address>",
      "Verified SES sender address (optional; enables reset emails)",
    )
    .option(
      "--alarm-email <address>",
      "Email address subscribed to CloudWatch alarm notifications (optional)",
    )
    .option("--admin-domain <domain>", "Custom domain for the admin site (prompted when omitted)")
    .option("--api-domain <domain>", "Custom domain for the API (prompted when omitted)")
    .option("--hosted-zone <id-or-name>", "Route 53 hosted zone for automatic DNS records")
    .option(
      "--cloudflare-zone <zone-name-or-id>",
      "Cloudflare zone for automatic DNS records (requires CLOUDFLARE_API_TOKEN)",
    )
    .option("--no-domains", "Skip custom domain configuration and deploy without domains")
    .option(
      "--no-admin",
      "Deploy only the API, media bucket, and users tables; skip the admin site",
    )
    .option(
      "--log-retention <days>",
      "Days to retain Lambda logs (default: 30; saved in .provisionless)",
    )
    .option(
      "--lambda-memory <mb>",
      "Lambda memory in MB for every deployed function (default: per-function sizes)",
    )
    .option(
      "--api-log-level <level>",
      "API request log level: debug, info, warn, error, or silent (default: info)",
    )
    .option("--test-user-username <username>", "Test user username (prompted when omitted)")
    .option("--test-user-password <password>", "Test user password (prompted when omitted)")
    .option("--test-user-email <email>", "Test user email (prompted when omitted)")
    .option(
      "--preflight",
      "Check the caller's IAM permissions with IAM policy simulation before provisioning",
      false,
    )
    .option("--dry-run", "Report what would be created or updated without modifying AWS", false)
    .addHelpText("after", formatCommandHelp(COMMAND_HELP.deploy))
    .action(
      async (options: {
        region: string;
        prefix?: string;
        mediaBucket?: string;
        emailFrom?: string;
        alarmEmail?: string;
        adminDomain?: string;
        apiDomain?: string;
        hostedZone?: string;
        cloudflareZone?: string;
        domains: boolean;
        admin: boolean;
        testUserUsername?: string;
        testUserPassword?: string;
        testUserEmail?: string;
        logRetention?: string;
        lambdaMemory?: string;
        apiLogLevel?: string;
        preflight: boolean;
        dryRun: boolean;
      }) => {
        await deploy({
          region: options.region,
          prefix: options.prefix,
          mediaBucket: options.mediaBucket,
          emailFrom: options.emailFrom,
          alarmEmail: options.alarmEmail,
          adminDomain: options.adminDomain,
          apiDomain: options.apiDomain,
          hostedZone: options.hostedZone,
          cloudflareZone: options.cloudflareZone,
          noDomains: options.domains === false,
          noAdmin: options.admin === false,
          testUserUsername: options.testUserUsername,
          testUserPassword: options.testUserPassword,
          testUserEmail: options.testUserEmail,
          logRetention:
            options.logRetention === undefined ? undefined : Number(options.logRetention),
          lambdaMemory:
            options.lambdaMemory === undefined ? undefined : Number(options.lambdaMemory),
          apiLogLevel: options.apiLogLevel,
          preflight: options.preflight,
          dryRun: options.dryRun,
        });
      },
    );
}
