import { fileURLToPath } from "node:url";

import { DEPLOY_HELP, parseDeployArgs } from "./config.ts";
import { deployWebsite } from "./deploy.ts";

export async function runDeployCli(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env,
  packageRoot = process.cwd(),
): Promise<number> {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(DEPLOY_HELP);
    return 0;
  }
  try {
    const config = parseDeployArgs(argv, { env, packageRoot });
    await deployWebsite(config);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[website] ${message}\n`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  runDeployCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
