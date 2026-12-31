# bexio-mcp-gateway

One container that lets several MCP clients work with [Bexio](https://www.bexio.com/) through the [Model Context Protocol](https://modelcontextprotocol.io/). Claude Desktop is one such client.

An admin signs in to Bexio once in the browser. After that the gateway refreshes the login in the background. Each person gets their own access key. Personal Access Tokens are not used: they expire after 60 days, must not be shared, and always have full rights.

This is a fork of [promptpartner/bexio-mcp-server](https://github.com/promptpartner/bexio-mcp-server). It is not affiliated with bexio AG.

## How this fork differs from the original

The original is an MCP server for one user, or one trusted network, with one Bexio login configured in its environment. This fork turns it into a gateway that several clients share.

| | Original | This fork |
|---|---|---|
| Clients | One client per local process, or HTTP with one optional shared token | Many clients at once, each with its own access key and session |
| Transport for remote clients | JSON-RPC over plain HTTP | MCP Streamable HTTP |
| Bexio login | Personal Access Token, or an OAuth token file you provide | An admin signs in once in the browser; the gateway stores the login encrypted and refreshes it |
| Administration | Environment variables | `/admin` page for Bexio logins and client permissions |
| Permissions | One setting for the whole server | Create, update and delete can be turned off per client |
| Traceability | No audit log | One log line per tool call, with the client's name |
| `download_file` | Files above 64 KB are written to the server's disk; the client gets a path | The client gets the content, up to 25 MB; never a path |
| `get_journal` with a date range | An object with scan statistics | A plain list |

Fixes from the original are taken over up to version 2.7.1, with their authors in the git history. Its newer features are not included, such as receipts on manual entries, the v4.0 bank payments or the read-only mode. The [changelog](CHANGELOG.md) lists what came from where.

The original's single-user modes still work, see [Single-user mode](#single-user-mode).

```
MCP client (client-1) ─┐
MCP client (client-2) ─┼─ HTTPS + access key ──▶ /mcp ── OAuth ──▶ Bexio API
MCP client (client-n) ─┘                         Bexio user "bexio-user"
```

- A **Bexio user** is one Bexio login. Several clients can share it. Another Bexio login is another user.
- A **client** is one MCP client. Its access key is stored only as a SHA-256 hash. Adding or revoking a client does not need a restart.

## Run

Build the image and run it behind whatever already terminates HTTPS for you. The public URL is the one you register at Bexio. The process listens on port **8000** unless you set `PORT`.

1. Create an app on [developer.bexio.com](https://developer.bexio.com). Set the redirect URL to `https://<your-domain>/oauth/callback`. Copy the client ID and client secret.
2. Start the container with a volume on `/data`. That volume holds the Bexio login and the client list. Without it, a new container forgets both.

```bash
docker build -t bexio-mcp-gateway .
docker run -d --name bexio-mcp-gateway \
  -p 8000:8000 \
  -v bexio-data:/data \
  -e PUBLIC_BASE_URL=https://<your-domain> \
  -e BEXIO_CLIENT_ID=<client id> \
  -e BEXIO_CLIENT_SECRET=<client secret> \
  -e TOKEN_ENCRYPTION_KEY="$(openssl rand -hex 32)" \
  -e GATEWAY_ADMIN_KEY=<at least 16 characters> \
  -e MCP_CLIENTS_FILE=/data/clients.json \
  bexio-mcp-gateway
```

| Variable | Required | Meaning |
|----------|----------|---------|
| `PUBLIC_BASE_URL` | yes | External URL, for example `https://gateway.example.com` |
| `BEXIO_CLIENT_ID` | yes | Client ID of the Bexio app |
| `BEXIO_CLIENT_SECRET` | yes | Client secret of the Bexio app |
| `TOKEN_ENCRYPTION_KEY` | yes | 64 hex characters. Back this up. Lose it and the stored login cannot be read. |
| `GATEWAY_ADMIN_KEY` | yes | Password for `/admin`, at least 16 characters |
| `MCP_CLIENTS_FILE` | no | Defaults to `/config/clients.json`. Point it at `/data/clients.json` so the client list survives a new container. |
| `BEXIO_DOWNLOAD_MAX_BYTES` | no | Largest file `download_file` returns, in bytes. Default `25000000` (25 MB). See [File downloads](#file-downloads). |
| `BEXIO_HTTP_BODY_LIMIT` | no | Largest request the gateway accepts, in bytes. Default `26214400` (25 MiB), which fits an upload of about 18 MB. A proxy in front has its own limit. |
| `PORT` | no | Listen port inside the container. Default `8000`. |

Forward `https://<your-domain>` to that port. Do not buffer `/mcp`: it uses server-sent events.

`https://<your-domain>/health` answers `{"status":"degraded"}` until a Bexio connection exists, then `{"status":"ok"}`.

`docker-compose.yml` is an optional example. It publishes port 8000 and does not terminate TLS. See [docs/docker.md](docs/docker.md).

## Connect Bexio

Open `https://<your-domain>/admin`. The user name can be anything; the password is `GATEWAY_ADMIN_KEY`.

Enter the Bexio user (`bexio-user` is filled in when nothing is connected yet) and choose **Connect with Bexio**. Sign in as that Bexio user, then approve the consent screen. The row shows `active` together with the company and the account.

The gateway requests the scopes the tools need. Payroll scopes are read-only. Narrow them with `BEXIO_SCOPES` (the list must contain `offline_access`). Bexio still enforces what that user is allowed to do.

## Add a client

```bash
docker exec bexio-mcp-gateway node dist/cli/client-add.js client-1 bexio-user --file /data/clients.json
```

The command prints the access key (`bmg_…`) once. Running it again for the same name replaces the key. To revoke someone, delete their entry in `/data/clients.json` or set `"disabled": true`.

On `/admin`, each client has five tool checkboxes. **List\*** and **Get\*** stay on. **Create\***, **Update\***, and **Delete\*** can be turned off. Update also covers tools that issue, send, mark, or edit. **Save** applies when that client connects again. A client with no saved choice can call every tool. Replacing its key keeps the choice.

Point the MCP client at `https://<your-domain>/mcp` and send this header on every request:

```
Authorization: Bearer bmg_the-access-key
```

The endpoint speaks [MCP Streamable HTTP](https://modelcontextprotocol.io/). How the client stores the URL and the header depends on that client.

Example for Claude Desktop, which starts a local process and does not call the URL itself:

```json
{
  "mcpServers": {
    "bexio": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://<your-domain>/mcp", "--header", "Authorization:${BEXIO_AUTH}"],
      "env": {
        "BEXIO_AUTH": "Bearer bmg_the-access-key"
      }
    }
  }
}
```

## Operations

Every tool call is written to the container log as one JSON line, with client, connection, tool, duration and outcome. Results and request bodies are not logged; see [PRIVACY.md](PRIVACY.md) for the full list.

If `/admin` shows `reconnect required`, use **Reconnect** on that row. Client keys stay valid. This happens when consent was revoked in Bexio, or when the gateway was offline for more than a year (the refresh token then expires).

Back up the `/data` volume and `TOKEN_ENCRYPTION_KEY`.

`BEXIO_ENABLED_CATEGORIES` limits which tool groups are registered. Example: `contacts,invoices,quotes,orders,projects,timetracking`. Known groups: `reference`, `company`, `banking`, `projects`, `timetracking`, `accounting`, `purchase`, `files`, `payroll`, `contacts`, `invoices`, `orders`, `quotes`, `payments`, `reminders`, `deliveries`, `items`, `reports`, `users`, `misc`, `notes`, `tasks`, `stock`, `docs`, `positions`.

### File downloads

`download_file` returns the file as `content_base64`, up to `BEXIO_DOWNLOAD_MAX_BYTES`. The limit counts the raw file, before base64. A path on the gateway host is never returned.

Above the limit the call fails with an MCP error (`isError: true`, code `FILE_TOO_LARGE`) that names both sizes, for example `File too large for download_file: 31.2 MB > limit 25 MB`.

Base64 adds a third: a 25 MB file is a response of about 33.4 MB. The gateway sets no limit on responses, so nothing else has to be raised there. A proxy in front of it must let a response of that size through on `/mcp`, and the client must allow enough time for the call. Request limits such as nginx `client_max_body_size` do not apply to downloads. Keep the value below about 350 MB; Node.js cannot build a larger response.

## Single-user mode

`stdio` and `http` from the original project still start when `MCP_MODE` is not `gateway`. They use `BEXIO_API_TOKEN` instead of OAuth. The company-switch tools are available only in that mode.

## Credits

- Original server: [promptpartner/bexio-mcp-server](https://github.com/promptpartner/bexio-mcp-server), building on the earlier server published at [bryner.tech](https://bryner.tech/).
- API fixes carried over from [abteilung/bexio-mcp-server](https://github.com/abteilung/bexio-mcp-server) and [Fabrik4/bexio-mcp](https://github.com/Fabrik4/bexio-mcp).
- OAuth design adapted from [asig/bexio-mcp-server](https://github.com/asig/bexio-mcp-server) (MIT).

## License

[MIT](LICENSE). Use of this software is at your own risk. The authors are not responsible for issues arising from its use with a Bexio account. "Bexio" is a trademark of Bexio AG.
