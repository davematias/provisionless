import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, it } from "vitest";

import { generateTools, type OpenApiDocument } from "./openapi.ts";
import { createMcpServer } from "./server.ts";

const DOCUMENT: OpenApiDocument = {
  paths: {
    "/health": { get: { operationId: "getHealth", summary: "Liveness check" } },
    "/users": { get: { operationId: "listUsers", summary: "List users" } },
  },
};

async function connect(call: Parameters<typeof createMcpServer>[0]["call"]) {
  const tools = generateTools(DOCUMENT);
  const server = createMcpServer({ tools, call, version: "test" });
  const client = new Client({ name: "test-client", version: "0.0.0" }, { capabilities: {} });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { client, server };
}

it("lists the generated tools and dispatches calls", async () => {
  const { client, server } = await connect(async (definition, args) => ({
    content: [{ type: "text", text: `${definition.tool.name}:${JSON.stringify(args)}` }],
  }));

  try {
    const list = await client.listTools();
    expect(list.tools.map((tool) => tool.name)).toEqual([
      "provisionless_get_health",
      "provisionless_list_users",
    ]);

    const result = await client.callTool({
      name: "provisionless_get_health",
      arguments: { probe: true },
    });
    expect(result.content).toEqual([
      { type: "text", text: 'provisionless_get_health:{"probe":true}' },
    ]);
  } finally {
    await client.close();
    await server.close();
  }
});

it("returns an error result for an unknown tool", async () => {
  const { client, server } = await connect(async () => ({
    content: [{ type: "text", text: "unused" }],
  }));

  try {
    const result = await client.callTool({ name: "provisionless_missing", arguments: {} });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([
      {
        type: "text",
        text: 'Unknown tool "provisionless_missing". Use tools/list to see the available tools.',
      },
    ]);
  } finally {
    await client.close();
    await server.close();
  }
});

it("turns a thrown proxy error into a tool error", async () => {
  const { client, server } = await connect(async () => {
    throw new Error("upstream unavailable");
  });

  try {
    const result = await client.callTool({
      name: "provisionless_get_health",
      arguments: {},
    });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([{ type: "text", text: "upstream unavailable" }]);
  } finally {
    await client.close();
    await server.close();
  }
});
