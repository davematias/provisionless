# @provisionless/mcp-server

An MCP (Model Context Protocol) server that exposes the Provisionless API as agent tools. It reads
the API's OpenAPI document, generates one tool per exposed operation, and proxies calls to the API
with the user's session cookie.

The server runs over **stdio** and is intended for local agents and coding assistants. Remote
HTTP transport is not supported yet: the MCP authorization specification forbids passing a client's
token through to an upstream API, and Provisionless has no OAuth authorization server or scoped
bearer tokens.

## Requirements

- Node.js 22 or newer.
- A deployed Provisionless API.
- A `provisionless_session` cookie from a signed-in user.

## Install

```bash
npm install -g @provisionless/mcp-server
```

This installs the `provisionless-mcp` command. You can also let an MCP host fetch it on demand with
`npx -y @provisionless/mcp-server`.

### Build from source

From the repository root:

```bash
npm install
npm run build --workspace=@provisionless/mcp-server
```

The executable is `packages/mcp-server/dist/index.js`.

## Configuration

| Variable                      | Required | Description                                                 |
| ----------------------------- | -------- | ----------------------------------------------------------- |
| `PROVISIONLESS_API_URL`       | Yes      | Base URL of the API, for example `https://api.example.com`. |
| `PROVISIONLESS_SESSION_TOKEN` | Yes      | Value of the `provisionless_session` cookie.                |
| `PROVISIONLESS_TIMEOUT_MS`    | No       | Request timeout in milliseconds. Defaults to `30000`.       |

### Getting a session token

Sign in to the admin site and copy the `provisionless_session` cookie from your browser's developer
tools, or call the API directly:

```bash
curl -sS -D - -X POST "$PROVISIONLESS_API_URL/auth/login" \
  -H 'content-type: application/json' \
  -d '{"username":"you@example.com","password":"your-password"}'
```

Copy the cookie value from the `set-cookie` response header. Treat it as a password: it grants the
same access as your account until it expires or your password changes. Do not commit it or paste it
into logs.

## MCP client configuration

Point your MCP host at the npm package and pass the two required variables:

```json
{
  "mcpServers": {
    "provisionless": {
      "command": "npx",
      "args": ["-y", "@provisionless/mcp-server"],
      "env": {
        "PROVISIONLESS_API_URL": "https://api.example.com",
        "PROVISIONLESS_SESSION_TOKEN": "the-cookie-value"
      }
    }
  }
}
```

The exact file and key differ per host; any host that supports stdio MCP servers works. For a
local build, use `"command": "node"` and the absolute path to
`packages/mcp-server/dist/index.js` instead.

## Tools

| Tool                                 | Access    |
| ------------------------------------ | --------- |
| `provisionless_get_health`           | Public    |
| `provisionless_get_current_user`     | Signed in |
| `provisionless_list_content_types`   | Admin     |
| `provisionless_get_content_type`     | Admin     |
| `provisionless_put_content_type`     | Admin     |
| `provisionless_delete_content_type`  | Admin     |
| `provisionless_list_content_entries` | Signed in |
| `provisionless_get_content_entry`    | Signed in |
| `provisionless_create_content_entry` | Signed in |
| `provisionless_update_content_entry` | Signed in |
| `provisionless_delete_content_entry` | Signed in |
| `provisionless_list_users`           | Admin     |
| `provisionless_create_user`          | Admin     |
| `provisionless_update_user`          | Admin     |

Sign-in, sign-out, password-reset operations, and `/openapi.json` are deliberately not exposed.
Credentials should not pass through the model, and account recovery is not agent work.

Tool inputs combine the operation's path and query parameters with its JSON request body. Results
return the API's JSON as text. API errors (including `401` and `403`) come back as tool errors with
the status and response body, so the agent sees the real reason a call failed. The server adds no
privilege of its own; the API's existing authentication and role checks make every decision.

## Security

- The session token stays on the local machine and is only sent to `PROVISIONLESS_API_URL`.
- The server never logs or returns the token.
- Do not run the server for untrusted users or expose it over a network.
- Treat CMS content returned by tools as untrusted text: it can contain instructions aimed at the
  model.

## Development

```bash
npm test --workspace=@provisionless/mcp-server
npm run test:integration --workspace=@provisionless/mcp-server
npm run typecheck --workspace=@provisionless/mcp-server
npm run lint --workspace=@provisionless/mcp-server
node packages/mcp-server/scripts/verify-package.mjs --tag mcp-server-vX.Y.Z
```

Unit tests cover tool generation, exclusions, request construction, cookie auth, and error mapping.
The integration test hosts the real API with in-memory stores, spawns the server over stdio, and
calls public, authenticated, and admin-only tools.
