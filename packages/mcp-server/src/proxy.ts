import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import type { ToolDefinition } from "./openapi.ts";

/** Configuration for the HTTP proxy that fronts the Provisionless API. */
export interface ProxyOptions {
  apiUrl: string;
  token: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 30_000;

function textResult(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    ...(isError ? { isError: true } : {}),
  };
}

function buildUrl(options: ProxyOptions, tool: ToolDefinition, args: Record<string, unknown>): URL {
  const path = tool.path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    const value = args[name];
    if (value === undefined || value === null) {
      throw new Error(`Missing required argument "${name}".`);
    }
    return encodeURIComponent(String(value));
  });
  const base = options.apiUrl.endsWith("/") ? options.apiUrl : `${options.apiUrl}/`;
  const url = new URL(path.replace(/^\//, ""), base);
  for (const parameter of tool.parameters) {
    if (parameter.in !== "query") {
      continue;
    }
    const value = args[parameter.name];
    if (value === undefined || value === null) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        url.searchParams.append(parameter.name, String(entry));
      }
    } else {
      url.searchParams.set(parameter.name, String(value));
    }
  }
  return url;
}

/**
 * Calls one API operation with the user's session cookie. The cookie is only ever attached to the
 * outbound request; it is never logged or included in a tool result.
 */
export async function callOperation(
  options: ProxyOptions,
  tool: ToolDefinition,
  args: Record<string, unknown>,
): Promise<CallToolResult> {
  const url = buildUrl(options, tool, args);
  const body = Object.fromEntries(
    tool.bodyProperties
      .filter((name) => args[name] !== undefined)
      .map((name) => [name, args[name]]),
  );
  const hasBody = Object.keys(body).length > 0;
  const headers: Record<string, string> = {
    accept: "application/json",
    cookie: `provisionless_session=${options.token}`,
  };
  if (hasBody) {
    headers["content-type"] = "application/json";
  }

  let response: Response;
  try {
    response = await (options.fetch ?? fetch)(url, {
      method: tool.method.toUpperCase(),
      headers,
      body: hasBody ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return textResult(
        `Request to ${tool.method.toUpperCase()} ${tool.path} timed out after ${options.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms.`,
        true,
      );
    }
    return textResult(
      `Request to ${tool.method.toUpperCase()} ${tool.path} failed: ${error instanceof Error ? error.message : String(error)}`,
      true,
    );
  }

  const text = await response.text();
  if (!response.ok) {
    return textResult(
      `HTTP ${response.status} ${response.statusText}${text ? `\n${text}` : ""}`.trim(),
      true,
    );
  }
  return textResult(text === "" ? "null" : text);
}
