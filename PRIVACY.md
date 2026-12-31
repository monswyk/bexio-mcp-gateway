# Privacy

Last updated: December 31, 2026

This describes what the bexio-mcp-gateway software stores and sends. Whoever runs the gateway is responsible for the data it processes. The software has no analytics and sends nothing to Monswyk AG or to the authors of the original project.

## What passes through

The gateway forwards requests of MCP clients to the Bexio API and returns the answers. This can be any data the connected Bexio user may see: contacts, invoices, payments, bookings, projects, payroll, documents. It does not store this data. Files are held in memory while they are transferred and are not written to disk.

The MCP client receives the answers. If the client works with an AI provider, it may pass them on. That is governed by the client and its provider, not by the gateway.

## What the gateway stores

| Where | Content |
|-------|---------|
| `connections.enc` in `DATA_DIR` | For each Bexio connection: access and refresh token, granted scopes, company name and ID, email address of the Bexio user, times and status. Encrypted with AES-256-GCM; the key is `TOKEN_ENCRYPTION_KEY`. |
| `clients.json` | For each client: name, SHA-256 hash of the access key, Bexio connection, allowed actions. The key itself is not stored. |

Removing a connection on `/admin` deletes its entry. Consent can also be revoked in Bexio.

## What the gateway logs

The log goes to the container's standard error output. How long it is kept depends on the logging setup of the host.

- **Tool calls:** time, client, connection, tool, outcome and duration. For failed calls also the start of the error message, which can quote content of the request.
- **Requests to Bexio:** method, path and query parameters, for example record IDs or a date range. Request bodies and answers are not logged.
- **Access:** opened and closed sessions, and the IP address of requests with a missing or wrong key.

Tokens and access keys are never logged.

## Single-user mode

In the `stdio` and `http` modes the Bexio API token comes from the environment and is not stored by the server.

## Third parties

The gateway connects to Bexio only: `api.bexio.com` and `auth.bexio.com`. See [Bexio's privacy policy](https://www.bexio.com/en-CH/privacy-policy).

## Questions

About the software: [GitHub issues](https://github.com/monswyk/bexio-mcp-gateway/issues). About the data in a particular gateway: whoever runs it.
