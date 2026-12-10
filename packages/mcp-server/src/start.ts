import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

import { readConfig } from "./config.ts";
import { generateTools, loadOpenApi, type ToolDefinition } from "./openapi.ts";
import { callOperation } from "./proxy.ts";
import { createMcpServer } from "./server.ts";

export interface StartOptions {
  transport: Transport;
  env?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
}

export interface StartResult {
  server: Server;
  tools: ToolDefinition[];
}

/** Loads the API's OpenAPI document, builds the tools, and connects the transport. */
export async function start(options: StartOptions): Promise<StartResult> {
  const config = readConfig(options.env);
  const document = await loadOpenApi(config.apiUrl, options.fetch);
  const tools = generateTools(document);
  const server = createMcpServer({
    tools,
    call: (tool, args) => callOperation({ ...config, fetch: options.fetch }, tool, args),
  });
  await server.connect(options.transport);
  return { server, tools };
}
