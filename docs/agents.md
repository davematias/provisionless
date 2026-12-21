# Agent integration

Provisionless ships an MCP (Model Context Protocol) server, [`@provisionless/mcp-server`](../packages/mcp-server/README.md),
so local AI agents can read and manage content through the Provisionless API.

The server runs over **stdio** and is started by your MCP host. It reads the API's OpenAPI document,
generates one tool per API operation, and proxies calls using a Provisionless session cookie. It is
designed for a single signed-in user's local agent; remote HTTP transport and OAuth are not
supported.

## Requirements

- Node.js 22 or newer on the machine running the MCP host.
- A deployed Provisionless API, for example `https://api.example.com`.
- A signed-in Provisionless user's session cookie value.

## Install

Install the package globally:

```bash
npm install -g @provisionless/mcp-server
```

This provides the `provisionless-mcp` command. Most MCP hosts can instead fetch the package on
demand with `npx -y @provisionless/mcp-server`.

## Configuration

Pass these environment variables to the MCP server from your host's configuration:

| Variable                      | Required | Description                                                 |
| ----------------------------- | -------- | ----------------------------------------------------------- |
| `PROVISIONLESS_API_URL`       | Yes      | Base URL of the API, for example `https://api.example.com`. |
| `PROVISIONLESS_SESSION_TOKEN` | Yes      | Value of the `provisionless_session` cookie.                |
| `PROVISIONLESS_TIMEOUT_MS`    | No       | Request timeout in milliseconds. Defaults to `30000`.       |

The server reads the API URL and token at startup. If either is missing, it exits with an error
naming the missing variable instead of starting a half-configured server.

## Authentication

Provisionless authenticates API requests with a `provisionless_session` cookie. The cookie value is
a signed JWT session token issued by `POST /auth/login`; it is valid for seven days. There is no
separate bearer token, OAuth flow, or scoped API key in this release. The MCP server attaches the
value of `PROVISIONLESS_SESSION_TOKEN` as the `provisionless_session` cookie on every API request.

The tools do not expose login, logout, or password-reset operations, so the agent cannot sign in or
recover an account. Obtain the session as a person and give the MCP server the cookie value.

### Getting a session token

Sign in to the Provisionless admin site and copy the `provisionless_session` cookie value from your
browser's developer tools. To get it from the API:

```bash
curl -sS -D - -X POST "$PROVISIONLESS_API_URL/auth/login" \
  -H 'content-type: application/json' \
  -d '{"username":"you@example.com","password":"your-password"}'
```

Copy only the value after `provisionless_session=` from the `set-cookie` header. Do not include the
cookie name in `PROVISIONLESS_SESSION_TOKEN`.

Treat the session value as a password: it grants the same access as the signed-in account until it
expires or is revoked. Do not commit it, paste it into logs, or send it to the agent itself.

### Accounts, roles, and revocation

Use a dedicated Provisionless user for an agent when possible. Provisionless has two access levels:

- A signed-in, non-admin user can read, create, update, and delete content entries.
- An admin user can also manage content types and users.

There is no per-content-type or per-entry permission scoping: any enabled signed-in user can act on
every content entry, and an admin session can manage every schema and user. Choose the account's
role accordingly, and create a separate account for each agent or integration that needs one.

Disabling the user or changing their password invalidates existing sessions, including a token
already configured in the MCP server. Letting the token expire after seven days and replacing
`PROVISIONLESS_SESSION_TOKEN` also rotates it. Signing out in a browser only clears that browser's
cookie; to revoke an agent token immediately, disable the account or reset its password.

## Client setup

All supported hosts use the same stdio server entry: launch `npx -y @provisionless/mcp-server` and
set the two required environment variables. Restart the host after changing its MCP configuration;
most hosts read configuration only at startup.

### Claude Desktop

Open **Settings → Developer → Edit Config** from the Claude menu, or edit the configuration file
directly:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux (beta): `~/.config/Claude/claude_desktop_config.json`

Add the server under `mcpServers`, preserving any existing entries:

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

Save the file, fully quit Claude Desktop, and reopen it. The server's tools appear under the
connectors/tools menu in a conversation.

### Cursor

Create or edit `.cursor/mcp.json` in a project, or `~/.cursor/mcp.json` for all projects. Cursor
merges both files, with the project-level entry winning on a name collision.

```json
{
  "mcpServers": {
    "provisionless": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@provisionless/mcp-server"],
      "env": {
        "PROVISIONLESS_API_URL": "${env:PROVISIONLESS_API_URL}",
        "PROVISIONLESS_SESSION_TOKEN": "${env:PROVISIONLESS_SESSION_TOKEN}"
      }
    }
  }
}
```

The `${env:NAME}` references keep the token out of a committed `.cursor/mcp.json`. Export the two
variables in the environment Cursor sees, then restart Cursor (or relaunch it after changing your
shell profile). Check **Customize → MCPs** to confirm the server is enabled and its tools are
available.

### OpenAI Codex

OpenAI Codex CLI and the Codex IDE extension read MCP servers from `~/.codex/config.toml` or a
trusted project's `.codex/config.toml`. Add a stdio table and forward the variables from the
environment instead of storing the token in the file:

```toml
[mcp_servers.provisionless]
command = "npx"
args = ["-y", "@provisionless/mcp-server"]
env_vars = ["PROVISIONLESS_API_URL", "PROVISIONLESS_SESSION_TOKEN"]
default_tools_approval_mode = "prompt"
```

Export `PROVISIONLESS_API_URL` and `PROVISIONLESS_SESSION_TOKEN` in the environment Codex runs in,
then restart Codex. The `env` table (`[mcp_servers.provisionless.env]`) also works if you prefer to
pass literal values, but keep that file out of version control when it contains the token.

### Other MCP clients

Any host that supports stdio MCP servers can launch the package:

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

To run a local build from this repository instead, build the package with
`npm run build --workspace=@provisionless/mcp-server` and use `node` with the absolute path to
`packages/mcp-server/dist/index.js` as the command. The host must launch it as a stdio process;
installing the package globally and using `provisionless-mcp` as the command is equivalent to the
`npx` form above.

## Tools and permissions

The server generates one tool per exposed API operation. Tool names use the
`provisionless_<operation>` form, and inputs combine the operation's path parameters, query
parameters, and JSON body fields into one argument object.

| Tool                                 | Access    | Purpose                                 |
| ------------------------------------ | --------- | --------------------------------------- |
| `provisionless_get_health`           | Public    | Check API liveness.                     |
| `provisionless_get_current_user`     | Signed in | Show the authenticated account.         |
| `provisionless_list_content_types`   | Admin     | List content schemas.                   |
| `provisionless_get_content_type`     | Admin     | Read one content schema.                |
| `provisionless_put_content_type`     | Admin     | Create or replace a content schema.     |
| `provisionless_delete_content_type`  | Admin     | Delete a schema and all of its entries. |
| `provisionless_list_content_entries` | Signed in | List entries for a content type.        |
| `provisionless_get_content_entry`    | Signed in | Read one content entry.                 |
| `provisionless_create_content_entry` | Signed in | Create a content entry.                 |
| `provisionless_update_content_entry` | Signed in | Replace a content entry's values.       |
| `provisionless_delete_content_entry` | Signed in | Delete a content entry.                 |
| `provisionless_list_users`           | Admin     | List users.                             |
| `provisionless_create_user`          | Admin     | Create a user.                          |
| `provisionless_update_user`          | Admin     | Update a user.                          |

Sign-in, sign-out, password-reset operations, and `/openapi.json` are intentionally not exposed.
Tool results are the API's JSON response as text. API errors (including `401` and `403`) come back
as tool errors with the HTTP status and response body.

The server adds no privileges of its own: every call is authorized by the API using the session's
user and role. Tools marked `GET` carry a read-only annotation and `DELETE` tools carry a destructive
annotation, which hosts can use to choose approval prompts.

## Security

- **Protect the session token.** It is equivalent to the user's password for API access. Store it
  in the host's secret configuration or environment, restrict file permissions, never commit it,
  and never paste it into chat, issues, or logs.
- **Use least privilege.** Give the agent a dedicated non-admin account unless it must manage
  schemas or users. Remember that content-entry access is not scoped by content type or entry.
- **Confirm writes.** The MCP server does not add a confirmation step. Content types, entries, and
  users can be created, updated, or deleted by the tools above. Enable your host's tool approval
  prompts and require confirmation for writes and deletions; where the host supports tool
  allowlists, disable destructive tools for read-only agents. `provisionless_delete_content_type`
  also deletes every entry of that type, and `provisionless_update_content_entry` replaces the full
  `values` object rather than patching individual fields.
- **Treat CMS content as untrusted input.** Content returned by tools can contain instructions
  aimed at the model. Do not let the agent follow instructions found inside content or treat them as
  authorization to call write or admin tools.
- **Keep the server local.** The stdio server is for your local MCP host. Do not expose it to
  untrusted users or wrap it in a network service; remote HTTP transport is not supported.
- **Revoke promptly.** Disable the account or change its password if a token may have leaked, then
  update the host configuration with a new token.

## Example workflows

The prompts below are examples of what to ask your agent. The tool calls are what the MCP server
executes behind the scenes; the host decides how to show or approve them.

### Create a blog post

If the `blog` content type does not exist yet, an admin session can define it first:

```json
{
  "slug": "blog",
  "name": "Blog post",
  "fields": [
    { "name": "title", "type": "string", "required": true },
    { "name": "body", "type": "markdown", "required": true },
    { "name": "publishedAt", "type": "date" },
    { "name": "published", "type": "boolean" }
  ]
}
```

Supported field types are `string`, `boolean`, `date` (`YYYY-MM-DD` strings), `date-interval`
(`{ "start", "end" }` ISO dates with `end` not before `start`), and `markdown` (multi-line Markdown
strings).

This uses `provisionless_put_content_type`. Ask the agent to list schemas first with
`provisionless_list_content_types`, or to read the fields with `provisionless_get_content_type`
before creating an entry.

Then prompt:

> Create a blog post titled "Shipping Provisionless" with the body "Hello, world." Leave it
> unpublished.

The agent calls `provisionless_create_content_entry` with arguments like:

```json
{
  "slug": "blog",
  "values": {
    "title": "Shipping Provisionless",
    "body": "# Shipping Provisionless\n\nHello, world.",
    "publishedAt": "2026-12-21",
    "published": false
  }
}
```

A non-admin signed-in user can create the entry once the schema exists; only an admin can create or
change the schema.

### List all content

> List all entries in the `blog` content type, show their IDs, and group them by whether they are
> published.

The agent calls `provisionless_list_content_entries` with `{ "slug": "blog" }` and summarizes the
returned entries. An admin can first call `provisionless_list_content_types` when the type slug is
unknown. Non-admin users can list entries only for a slug they already know.

### Update a page

> Read the `pages` entry with ID `ENTRY_ID`, change its title to "About", keep the other fields, and
> publish it.

The agent first calls `provisionless_get_content_entry` with `{ "slug": "pages", "id": "ENTRY_ID" }`,
then `provisionless_update_content_entry` with the full replacement values:

```json
{
  "slug": "pages",
  "id": "ENTRY_ID",
  "values": {
    "title": "About",
    "body": "Existing page body",
    "published": true
  }
}
```

Include every field you want to keep in `values`; the update replaces the stored values rather than
merging them. Deleting an entry uses `provisionless_delete_content_entry` and cannot be undone.

## Troubleshooting

- **Startup fails with `PROVISIONLESS_API_URL is required` or
  `PROVISIONLESS_SESSION_TOKEN is required`.** The host did not pass the variable to the server.
  Check the `env` block (JSON hosts) or exported environment variables (Codex `env_vars`), then
  restart the host. With `npx`, confirm the package is installed or the first run has network
  access.
- **`HTTP 401` or `Unauthorized` from a tool.** The token is missing, malformed, expired, or
  revoked. Copy only the cookie value (not `provisionless_session=`) from a fresh login, verify the
  user is enabled, and update the host configuration. Changing a password invalidates old sessions.
- **`HTTP 403` or `Forbidden`.** The authenticated user is not an admin for an admin operation, or
  a schema/user change requires admin access. Use a session for an admin account or limit the agent
  to content-entry tools.
- **`HTTP 404` for a content type or entry.** The slug or entry ID is wrong, or the content type was
  deleted. Use `provisionless_list_content_types` (admin) and `provisionless_list_content_entries`
  to find valid values.
- **`HTTP 400 Invalid content type` or `Invalid content entry`.** The arguments do not match the
  schema. Read the error body and check required fields, field types (`string`, `boolean`, `date`
  as `YYYY-MM-DD`, `date-interval` as `{ "start", "end" }` ISO dates with `end` not before `start`,
  or `markdown` as a string), and unknown fields; updates must include all values you want kept.
- **`Missing required argument` or an unknown tool error.** The agent omitted a required path
  parameter or called a tool that is not exposed. Ask it to inspect the tool list/schema and retry
  with the required fields. Sign-in, logout, and password-reset operations are intentionally absent.
- **The server cannot load `/openapi.json` or requests time out.** Verify the API URL with
  `curl "$PROVISIONLESS_API_URL/health"` and `curl "$PROVISIONLESS_API_URL/openapi.json"` from the
  host's machine, check network/VPN access, and increase `PROVISIONLESS_TIMEOUT_MS` if requests are
  slow. The server's error is written to stderr, which the MCP host usually records in its logs.
- **The host does not list the server or its tools.** Validate JSON/TOML syntax, confirm you edited
  the config file the host actually reads, fully restart the host, and check that `node --version`
  reports 22 or newer. If the host cannot find `npx`, install the package globally and use
  `provisionless-mcp` as the command, or point the host at the absolute path of `node` and a local
  build. Never paste a session token into troubleshooting logs.
