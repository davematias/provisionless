#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { start } from "./start.ts";

try {
  await start({ transport: new StdioServerTransport() });
} catch (error) {
  console.error(`provisionless-mcp: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
