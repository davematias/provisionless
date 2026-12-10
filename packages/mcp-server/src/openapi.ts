import type { Tool, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

/** The subset of the OpenAPI document the tool generator needs. */
export interface OpenApiDocument {
  paths?: Record<string, Record<string, OpenApiOperation | undefined>>;
}

/** An operation entry from the OpenAPI document. */
export interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    content?: {
      "application/json"?: {
        schema?: JsonSchema;
      };
    };
  };
}

/** A path or query parameter from the OpenAPI document. */
export interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: JsonSchema;
}

/** A JSON Schema fragment as emitted by the API's OpenAPI document. */
export interface JsonSchema {
  type?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  [key: string]: unknown;
}

/** A generated tool plus the operation metadata the proxy needs to call it. */
export interface ToolDefinition {
  tool: Tool;
  method: string;
  path: string;
  parameters: OpenApiParameter[];
  bodyProperties: string[];
}

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;

/** Account-recovery and sign-in operations are deliberately not exposed to agents. */
export const EXCLUDED_OPERATION_IDS = new Set([
  "login",
  "logout",
  "requestPasswordReset",
  "createPasswordResetLink",
  "confirmPasswordReset",
]);

/** Operations the API protects with `requireAdmin`. */
const ADMIN_OPERATION_IDS = new Set([
  "listUsers",
  "createUser",
  "updateUser",
  "listContentTypes",
  "getContentType",
  "putContentType",
  "deleteContentType",
]);

function snakeCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9_]/g, "_")
    .toLowerCase();
}

function toolName(operationId: string): string {
  return `provisionless_${snakeCase(operationId)}`;
}

function operationAnnotations(method: string): ToolAnnotations {
  return {
    readOnlyHint: method === "get",
    destructiveHint: method === "delete",
    idempotentHint: method === "get" || method === "put" || method === "delete",
    openWorldHint: false,
  };
}

function operationDescription(operation: OpenApiOperation, operationId: string): string {
  const parts = [operation.summary, operation.description].filter(
    (part): part is string => typeof part === "string" && part.trim() !== "",
  );
  if (ADMIN_OPERATION_IDS.has(operationId)) {
    parts.push("Requires an admin session.");
  }
  return parts.join(" ");
}

/** Fetches and parses the API's OpenAPI document. */
export async function loadOpenApi(
  apiUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OpenApiDocument> {
  const url = `${apiUrl.replace(/\/+$/, "")}/openapi.json`;
  const response = await fetchImpl(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Could not load ${url}: HTTP ${response.status} ${response.statusText}.`);
  }
  const document: unknown = await response.json();
  if (!document || typeof document !== "object") {
    throw new Error(`${url} did not return a JSON object.`);
  }
  return document as OpenApiDocument;
}

/** Generates one MCP tool per exposed operation in the document. */
export function generateTools(document: OpenApiDocument): ToolDefinition[] {
  const paths = document.paths;
  if (!paths || typeof paths !== "object") {
    throw new Error("The OpenAPI document has no paths object.");
  }

  const tools: ToolDefinition[] = [];
  for (const [path, item] of Object.entries(paths)) {
    if (!item || typeof item !== "object") {
      continue;
    }
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!operation?.operationId || EXCLUDED_OPERATION_IDS.has(operation.operationId)) {
        continue;
      }
      tools.push(buildTool(path, method, operation));
    }
  }
  return tools;
}

function buildTool(path: string, method: string, operation: OpenApiOperation): ToolDefinition {
  const operationId = operation.operationId as string;
  const properties: Record<string, JsonSchema> = {};
  const required = new Set<string>();

  for (const parameter of operation.parameters ?? []) {
    if (parameter.in !== "path" && parameter.in !== "query") {
      throw new Error(
        `Operation "${operationId}" uses an unsupported ${parameter.in} parameter "${parameter.name}".`,
      );
    }
    properties[parameter.name] = {
      ...parameter.schema,
      description: parameter.description,
    };
    if (parameter.required) {
      required.add(parameter.name);
    }
  }

  const bodySchema = operation.requestBody?.content?.["application/json"]?.schema;
  const bodyProperties = Object.keys(bodySchema?.properties ?? {});
  for (const name of bodyProperties) {
    if (properties[name]) {
      throw new Error(
        `Operation "${operationId}" has a request body field "${name}" that collides with a parameter.`,
      );
    }
    properties[name] = bodySchema?.properties?.[name] ?? {};
    if (bodySchema?.required?.includes(name)) {
      required.add(name);
    }
  }

  const tool: Tool = {
    name: toolName(operationId),
    description: operationDescription(operation, operationId),
    inputSchema: {
      type: "object",
      properties,
      required: [...required],
      additionalProperties: false,
    },
    annotations: operationAnnotations(method),
  };

  return {
    tool,
    method,
    path,
    parameters: operation.parameters ?? [],
    bodyProperties,
  };
}
