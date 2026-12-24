# PayZu MCP

Model Context Protocol servers for the [PayZu APIs](https://docs.payzu.com.br). Plug into Antigravity, Claude Code, Claude Desktop, Cursor, Windsurf, and any other MCP-compatible AI client so the assistant can call PayZu directly with typed tools.

AI agents: read [AGENTS.md](AGENTS.md).

## Packages

| Package | API | Tools | Hosted | Local |
|---|---|---|---|---|
| [`@payzu/mcp-pix`](packages/pix) | PayZu Pix | 50 | `https://mcp.payzu.com.br/mcp` | `npx -y @payzu/mcp-pix` |
| [`@payzu/mcp-gateway`](packages/gateway) | PayZu Gateway | 63 | `https://mcp.payzu.com.br/gateway/mcp` | `npx -y @payzu/mcp-gateway` |
| [`@payzu/mcp-exchange`](packages/exchange) | PayZu Câmbio | 16 | `https://mcp.payzu.com.br/exchange/mcp` | `npx -y @payzu/mcp-exchange` |
| [`@payzu/mcp-hub`](packages/hub) | PayZu Conta Hub | 43 | `https://mcp.payzu.com.br/hub/mcp` | `npx -y @payzu/mcp-hub` |
| [`@payzu/mcp-onboarding`](packages/onboarding) | PayZu Onboarding | 15 | `https://mcp.payzu.com.br/onboarding/mcp` | `npx -y @payzu/mcp-onboarding` |

Hosted servers never move money out of the account. The tools that do exist only in the local install.

## Hosted server (no install)

Point any MCP client that supports remote servers at the hosted endpoint — no Node, no install:

```
https://mcp.payzu.com.br/mcp
```

[![Install in Cursor](https://img.shields.io/badge/Cursor-Install_payzu--pix-000000?logo=cursor)](https://cursor.com/en/install-mcp?name=payzu-pix&config=eyJ1cmwiOiJodHRwczovL21jcC5wYXl6dS5jb20uYnIvbWNwIn0=)
[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_payzu--pix-0098FF?logo=githubcopilot)](https://insiders.vscode.dev/redirect/mcp/install?name=payzu-pix&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.payzu.com.br%2Fmcp%22%7D)

- **claude.ai / Claude Desktop** — Settings → Connectors → *Add custom connector* → paste the URL. A PayZu authorization page opens; paste your API token once and you're connected (OAuth — the client never sees or stores the token).
- **Claude Code** — `claude mcp add --transport http payzu-pix https://mcp.payzu.com.br/mcp` (OAuth prompt on first use), or pass the token directly with `--header "Authorization: Bearer <token>"`.
- **Cursor / Windsurf / VS Code** — use the buttons above or add `{"url": "https://mcp.payzu.com.br/mcp"}` to your MCP config.

The server is stateless and holds no credentials: OAuth access tokens are sealed wrappers around your own API token, decrypted per request and forwarded to the PayZu API — exactly as if you called the API directly.

## Local server (stdio)

`~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "payzu-pix": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-pix"],
      "env": { "PAYZU_TOKEN": "<token>" }
    }
  }
}
```

Restart Claude Desktop. Test by asking _"qual meu saldo PayZu?"_ — Claude will call `account_balance` automatically.

## Pix conventions

Each package documents its own rules. Mind the unit: Pix takes decimals in BRL, Gateway and Conta Hub take integers in cents, Câmbio takes integers as strings.

- **Amounts in BRL decimals** (`99.90`, not `9990`). Centavos at input are rejected.
- **`clientReference` required** on all create operations for idempotency.
- **`callbackUrl` optional** on creates: pass it when you have an endpoint to be notified of status changes, or poll with the get tools.
- **Auto-retry on reads only** (`GET`) on 408, 429, 500, 502, 503 and 504, with exponential backoff + jitter (3 attempts). Creates are never retried.
- **Errors include `errorCode` and `requestId`** propagated from the API.
- **Zero admin endpoints** exposed — only public/user-facing API surface.

## Sandbox

Point the server at the [sandbox](https://docs.payzu.com.br/docs/pix/ambientes) with a sandbox token:

```json
"env": {
  "PAYZU_TOKEN": "<your-sandbox-token>",
  "PAYZU_API_URL": "https://api.pix.sandbox.payzu.dev/v1"
}
```

## Development

```bash
pnpm install
pnpm -r build
pnpm test
pnpm sync  # rewrites the generated tools from the published contracts
cd packages/pix && PAYZU_TOKEN=xxx node dist/index.js  # stdio mode
```

Test with MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node packages/pix/dist/index.js
```

## Related

- Documentation: [docs.payzu.com.br](https://docs.payzu.com.br)
- SDKs: [`payzu-pix`](https://www.npmjs.com/package/payzu-pix) (npm), [`payzu-pix`](https://pypi.org/project/payzu-pix/) (pypi)
- llms-full.txt: [docs.payzu.com.br/llms-full.txt](https://docs.payzu.com.br/llms-full.txt)

## License

MIT
