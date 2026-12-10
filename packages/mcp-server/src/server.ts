import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolResult,
} from "@modelcontextprotocol/sdk/types.js";

import type { ToolDefinition } from "./openapi.ts";

export interface McpServerOptions {
  tools: ToolDefinition[];
  call: (tool: ToolDefinition, args: Record<string, unknown>) => Promise<CallToolResult>;
  version?: string;
}

function errorResult(message: string): CallToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

/** Builds the MCP server that lists the generated tools and dispatches their calls. */
export function createMcpServer(options: McpServerOptions): Server {
  const byName = new Map(options.tools.map((definition) => [definition.tool.name, definition]));
  const server = new Server(
    { name: "provisionless-mcp", version: options.version ?? "0.0.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: options.tools.map((definition) => definition.tool),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const definition = byName.get(request.params.name);
    if (!definition) {
      return errorResult(
        `Unknown tool "${request.params.name}". Use tools/list to see the available tools.`,
      );
    }
    try {
      return await options.call(definition, request.params.arguments ?? {});
    } catch (error) {
      return errorResult(error instanceof Error ? error.message : String(error));
    }
  });

  return server;
}
