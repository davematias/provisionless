# Agent integration

How to expose the Provisionless API to AI agents, and what to build first. This document records
the research and the recommended design; it is not a description of shipped functionality.

## Recommendation

Build an MCP (Model Context Protocol) server as a new `@provisionless/mcp-server` package that:

- speaks MCP over **stdio** first, for local agents and coding assistants;
- generates its tools from the committed `openapi.json` document, so the REST API stays the single
  source of truth;
- proxies those tools to the deployed API using a session token supplied through the environment.

Defer remote HTTP transport. The MCP authorization specification forbids passing a client's token
through to an upstream API, and Provisionless has no OAuth authorization server yet. A remote MCP
server needs a proper token-exchange or OAuth design before it can accept untrusted clients.

## Why MCP

MCP is a JSON-RPC 2.0 protocol for connecting model hosts to external capabilities. Servers expose
tools (functions), resources (context), and prompts (templates); clients discover them at runtime.
That matches the problem here: an agent should discover CMS operations and their JSON Schemas
without hard-coding the REST surface into every host.

| Approach                              | Fit                                                                                                   | Trade-offs                                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| MCP server wrapping the REST API      | **Recommended.** Standard discovery, tool annotations, one server for every MCP host, no API rewrite. | New package and protocol code; another process to run.                                                              |
| Host consumes `openapi.json` directly | Good fallback. The spec is already generated and complete.                                            | Tool quality and auth handling are left to each host; cookie auth is awkward; no standard annotations or resources. |
| GraphQL layer                         | Poor. No GraphQL server exists, and CMS operations are simple CRUD.                                   | Adds a schema and resolver layer for no clear gain; still needs agent integration.                                  |
| Custom agent protocol                 | Poor.                                                                                                 | No ecosystem support; every host needs custom code.                                                                 |

MCP and OpenAPI are complementary: OpenAPI describes the HTTP contract, and the MCP server turns
that contract into agent-friendly tools.

The current specification (2025-11-25) defines two standard transports:

- **stdio**: the client launches the server and exchanges newline-delimited JSON-RPC messages. This
  is the right default for local use.
- **Streamable HTTP**: one endpoint that accepts POST and optional GET/SSE, with optional sessions.
  The older HTTP+SSE transport is deprecated.

## Authentication

The API authenticates with an HS256 JWT stored in the `provisionless_session` cookie. The token
lives for seven days, is invalidated when the user's password changes, and the OpenAPI document
declares it as the `cookieAuth` scheme. There are no bearer tokens or scopes.

### stdio (recommended first)

The MCP server reads two values from its environment:

| Variable                      | Purpose                                      |
| ----------------------------- | -------------------------------------------- |
| `PROVISIONLESS_API_URL`       | Base URL of the deployed API.                |
| `PROVISIONLESS_SESSION_TOKEN` | Value of the `provisionless_session` cookie. |

On each tool call the server sends `Cookie: provisionless_session=<token>` upstream. The token is
the user's own credential, stays on the local machine, and is never written to stdout or logs. A
small login helper (or a documented browser step) can produce the cookie without asking the model
to handle a password.

Do **not** expose a `login` tool that accepts a username and password: credentials would pass
through the model and the host transcript. Keep sign-in outside the tool surface.

### Streamable HTTP (deferred)

For a remote server, the MCP client obtains an access token from an authorization server, and the
MCP server validates that the token was issued for it. It must not forward that token to the
Provisionless API. Supporting remote agents therefore needs one of:

1. Provisionless acting as an OAuth 2.1 authorization server, issuing audience-bound tokens to MCP
   clients; or
2. an API token-exchange endpoint plus scoped bearer tokens on the API, with the MCP server
   exchanging its own token for an API token.

A temporary local-only HTTP mode is acceptable if it binds to `127.0.0.1`, validates the `Origin`
header, and uses the same environment token. It should be documented as local-only and not exposed
to a network.

## Tool surface

Tools derive from `operationId` values. Names use `provisionless_<snake_case(operation_id)>` so they
are stable and unambiguous across hosts. Descriptions come from each operation's `summary` and
`description`, plus the required role.

| Tool                                 | HTTP operation                 | Access        |
| ------------------------------------ | ------------------------------ | ------------- |
| `provisionless_get_health`           | `GET /health`                  | Public        |
| `provisionless_get_current_user`     | `GET /auth/me`                 | Authenticated |
| `provisionless_list_content_types`   | `GET /content-types`           | Admin         |
| `provisionless_get_content_type`     | `GET /content-types/{slug}`    | Admin         |
| `provisionless_put_content_type`     | `PUT /content-types/{slug}`    | Admin         |
| `provisionless_delete_content_type`  | `DELETE /content-types/{slug}` | Admin         |
| `provisionless_list_content_entries` | `GET /content/{slug}`          | Authenticated |
| `provisionless_get_content_entry`    | `GET /content/{slug}/{id}`     | Authenticated |
| `provisionless_create_content_entry` | `POST /content/{slug}`         | Authenticated |
| `provisionless_update_content_entry` | `PUT /content/{slug}/{id}`     | Authenticated |
| `provisionless_delete_content_entry` | `DELETE /content/{slug}/{id}`  | Authenticated |
| `provisionless_list_users`           | `GET /users`                   | Admin         |
| `provisionless_create_user`          | `POST /users`                  | Admin         |
| `provisionless_update_user`          | `PATCH /users/{username}`      | Admin         |

Exclude these operations from the first version:

- `login`, `logout`: credentials belong outside the model.
- `requestPasswordReset`, `createPasswordResetLink`, `confirmPasswordReset`: account-recovery
  flows are not agent work and create a takeover surface.
- `/openapi.json`: the server consumes it, agents should not call it as a tool.

Tool inputs merge the operation's path and query parameters with its JSON request body. Request
body properties are flattened into the top-level schema for ergonomics; reject generation if a body
property collides with a path or query parameter. Required fields stay required.

Annotations reflect HTTP semantics: `readOnlyHint` for GET, `destructiveHint` for DELETE,
`idempotentHint` for GET/PUT/DELETE, and `openWorldHint: false`. Results return the API's JSON as a
text content block. Non-2xx responses become `isError: true` with the status code and response body,
so the model can see a 401, 403, or validation error instead of a transport failure.

## Architecture

```
packages/mcp-server/
  src/index.ts      # bin entry, stdio transport, config from env
  src/openapi.ts    # load and validate openapi.json, generate tool definitions
  src/proxy.ts      # build request URL/body, attach cookie, map errors
  src/server.ts     # register tools with the MCP SDK
  src/*.test.ts
```

Use `@modelcontextprotocol/sdk` (v1.x) for the JSON-RPC lifecycle and stdio transport; its tool
registration accepts JSON Schema input definitions. Fetch `openapi.json` from the configured API at
startup, cache it for the process, and fail with a clear message if it cannot be loaded. Do not copy
the spec into the package at build time: the server should describe the API it is actually talking
to.

The server adds no privilege of its own. It forwards the user's session, and the API's existing
`requireAuth`/`requireAdmin` middleware makes every authorization decision. A 401 or 403 from the API
is returned to the agent unchanged.

## Security

- Never log the cookie, the token, or request bodies by default. Redact credentials in error paths.
- Keep the excluded account-recovery and sign-in operations out of the tool list.
- Bind any HTTP listener to `127.0.0.1` and validate `Origin`; remote mode waits for the OAuth work.
- Add request timeouts and surface upstream failures as tool errors rather than crashing the server.
- Treat CMS content returned by tools as untrusted text: a content value can contain instructions
  aimed at the model. Tool descriptions are trusted because they come from this repository, but tool
  results are data, not instructions.

## Testing

- Unit tests for tool generation from a small fixture OpenAPI document: names, descriptions, input
  schemas, required fields, annotations, and the exclusion list.
- Unit tests for the proxy: path/query substitution, JSON body construction, cookie header, 401/403
  mapping, and timeouts.
- An end-to-end stdio test that starts the API app on a local HTTP server with in-memory stores,
  connects an MCP client, lists tools, and calls `get_health`, an authenticated read, and an
  unauthorized admin operation.
- Manual verification with MCP Inspector or a local agent host: initialize, `tools/list`,
  `tools/call` against a real deployment.

## Prototype results

A throwaway prototype (Node built-ins only, no new dependencies) confirmed the approach:

- generated 19 tool definitions from the current `openapi.json`, with JSON Schemas and annotations;
- completed the 2025-11-25 `initialize` handshake over stdio;
- served `tools/list` and proxied `provisionless_get_health` and `provisionless_get_current_user`
  to a stub API;
- forwarded the `provisionless_session` cookie and returned the JSON as text content.

This validates the transport, generation, and proxying. It did not exercise a real deployment
because the local API needs DynamoDB tables; that belongs in the integration test above.

## Implementation path

1. Scaffold `packages/mcp-server` with the MCP SDK, a `provisionless-mcp` bin, config parsing, and a
   README.
2. Implement the OpenAPI loader and tool generator with unit tests and the exclusion list.
3. Implement the proxy, cookie auth, timeouts, and error mapping with unit tests.
4. Wire stdio transport, add the end-to-end test, and verify manually against a deployment.
5. Only then design the remote HTTP mode: OAuth/token exchange, audience validation, scopes, and
   audit logging. Do not ship token passthrough as an interim remote design.
6. Optional follow-ups: expose content types as MCP resources, add prompts for common workflows, and
   offer `provisionless mcp` as a CLI convenience wrapper.

## Open questions

- Should the server live in its own package or as a CLI subcommand? A separate package keeps the CLI
  deployment-focused and lets the MCP server evolve independently; a subcommand can follow later.
- How should users obtain the session token? A login helper that stores it in a local config file is
  friendlier than copying a cookie from browser devtools.
- Should destructive tools be opt-in behind a read-only flag? Some hosts will prefer it.
- What audit trail is needed before remote agents are allowed to change content?

## References

- [MCP specification 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25)
- [MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- [MCP security best practices](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)
- [OpenAPI specification](https://spec.openapis.org/oas/v3.0.3)
