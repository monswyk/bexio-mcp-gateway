# bexio-mcp-gateway

MCP server for [Bexio](https://www.bexio.com/), the Swiss accounting platform: 315 tools for contacts, invoices, projects, time tracking, accounting, purchase, files, banking and payroll.

This folder holds the source code. How to run the gateway for several clients, connect Bexio and add clients is described in the [main README](https://github.com/monswyk/bexio-mcp-gateway#readme).

The package is not published on npm. Build it from source:

```bash
git clone https://github.com/monswyk/bexio-mcp-gateway.git
cd bexio-mcp-gateway/src
npm ci && npm run build
```

## Modes

| Mode | Start | Login at Bexio |
|------|-------|----------------|
| Gateway, several clients | `node dist/index.js --mode gateway` | OAuth, see the main README |
| Single user, stdio | `BEXIO_API_TOKEN=<token> node dist/index.js` | Personal Access Token |
| Single user, HTTP | `BEXIO_API_TOKEN=<token> node dist/index.js --mode http --host 127.0.0.1` | Personal Access Token |

The single-user HTTP mode has **no authentication**. It listens on all interfaces unless `--host` is set, so keep it on `127.0.0.1`. For access over the network use the gateway mode.

## Tests

```bash
npx tsc --noEmit
npx vitest run
```

The tests use fakes and never call Bexio. The `verify-*` and `probe-*` files in `scripts/` come from upstream; several of them call the real Bexio API.

## Credits and license

Fork of [promptpartner/bexio-mcp-server](https://github.com/promptpartner/bexio-mcp-server). MIT, see [LICENSE](LICENSE). Not affiliated with Bexio AG; "Bexio" is a trademark of Bexio AG.
