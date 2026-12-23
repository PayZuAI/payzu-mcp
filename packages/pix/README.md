# @payzu/mcp-pix

MCP server for the [PayZu Pix Processamento](https://docs.payzu.com.br/docs/pix/sobre) API. Plugs into Claude, Claude Code, Cursor, VS Code, Antigravity, Windsurf, and any other MCP-compatible AI client to let the assistant call PayZu's Pix API directly with typed tools.

**50 tools** covering every operation of the public Pix API: charges, withdrawals, refunds, internal transfers, account info, reports, webhooks, callbacks and MED infractions. No admin endpoints exposed.

## Hosted server (no install)

```
https://mcp.payzu.com.br/mcp
```

Authentication is OAuth: the browser asks for your API token once, and no credential is stored in your client config.

- **Claude (web, desktop, mobile)** — Settings, Connectors, Add custom connector, paste the URL above.
- **Claude Code** — `claude mcp add --transport http payzu-pix https://mcp.payzu.com.br/mcp`
- **Cursor** — [install](https://cursor.com/en/install-mcp?name=payzu-pix&config=eyJ1cmwiOiJodHRwczovL21jcC5wYXl6dS5jb20uYnIvbWNwIn0=)
- **VS Code** — [install](https://insiders.vscode.dev/redirect/mcp/install?name=payzu-pix&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.payzu.com.br%2Fmcp%22%7D)

The shared hosted server exposes 46 tools and does not move money out of the account. Withdrawals, refunds and internal transfers (marked ¹ below) are not registered there, because a shared server has a single egress IP and that defeats the per-account IP whitelist that protects cash-out. Install locally to use them.

Every tool declares a `title` and `readOnlyHint` or `destructiveHint`, so clients can tell reads from writes.

## Local install (all 50 tools)

### Claude Desktop

Add to `claude_desktop_config.json` (`~/Library/Application Support/Claude/` on macOS, `%APPDATA%\Claude\` on Windows):

```json
{
  "mcpServers": {
    "payzu-pix": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-pix"],
      "env": {
        "PAYZU_TOKEN": "<your-bearer-token-from-dashboard>"
      }
    }
  }
}
```

### Cursor

Add to `.cursor/mcp.json` in your project (or `~/.cursor/mcp.json` globally):

```json
{
  "mcpServers": {
    "payzu-pix": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-pix"],
      "env": { "PAYZU_TOKEN": "..." }
    }
  }
}
```

### Claude Code

```bash
claude mcp add payzu-pix --env PAYZU_TOKEN=<your-token> -- npx -y @payzu/mcp-pix
```

## Configuration

| Env var | Required | Default | Description |
|---|---|---|---|
| `PAYZU_TOKEN` | yes | — | Bearer token from the [dashboard](https://web.payzu.com.br/developers/credentials) |
| `PAYZU_API_URL` | no | `https://api.pix.payzu.com.br/v1` | Set `https://api.pix.sandbox.payzu.dev/v1` to use the [sandbox](https://docs.payzu.com.br/docs/pix/ambientes) |

## Revoking access

The hosted server issues stateless OAuth tokens that wrap your API token, so there is no server-side session to delete. To cut off a connected client, rotate your API token in the [dashboard](https://web.payzu.com.br/developers/credentials) — every issued token stops working at the API on the next call.

## Tools

Each tool description links to the corresponding endpoint page in [docs.payzu.com.br](https://docs.payzu.com.br/docs/pix/sobre).

### Pix charges (4)
- `pix_create` — POST /pix
- `pix_get` — GET /pix
- `pix_qr_code` — GET /pix/qr-code/{transactionId}
- `pix_proof` — GET /proof/{id}

### Withdrawals (6)
- `withdraw_create` — POST /withdraw (by Pix key) ¹
- `withdraw_get` — GET /withdraw
- `withdraw_by_qr` — POST /withdraw/qrcode ¹
- `withdraw_read_qr` — POST /pix/qrcode/read
- `withdraw_dict` — GET /pix/key?pixKey={key}
- `withdraw_proof` — GET /withdraw/proof/{id}

### Refunds (1)
- `refund_create` — POST /refund/{transactionId} ¹

### Webhooks (8)
- `webhooks_create` — POST /user/webhooks
- `webhooks_list` — GET /user/webhooks
- `webhooks_get` — GET /user/webhooks/{id}
- `webhooks_update` — PATCH /user/webhooks/{id}
- `webhooks_delete` — DELETE /user/webhooks/{id}
- `webhooks_rotate_secret` — POST /user/webhooks/{id}/rotate-secret
- `webhooks_sent_quantity` — GET /user/webhooks/sent/quantity
- `webhooks_sent_detail` — GET /user/webhooks/{id}/sent/{callbackId}

### Internal transfer (2)
- `internal_transfer_create` — POST /internal-transfer ¹
- `internal_transfer_get` — GET /internal-transfer

### Account (5)
- `account_profile` — GET /user
- `account_balance` — GET /user/balance
- `account_pix_key` — GET /user/pix-keys
- `account_allowed_cnpjs` — GET /user/whitelist/cnpj
- `account_allowed_pix_keys` — GET /user/whitelist/pix-key

### Reports (11)
- `reports_list_transactions` — GET /user/transactions
- `reports_get_transaction` — GET /user/transactions/{id}
- `reports_create_csv` — POST /user/report
- `reports_list_jobs` — GET /user/report
- `reports_get_job` — GET /user/report/{id}
- `reports_download` — POST /user/report/{id}/download
- `reports_bank_statements` — GET /user/bank-statements
- `reports_bank_statement` — GET /user/bank-statements/{id}
- `reports_deposit_pending` — GET /user/deposit-pending
- `reports_deposit_pending_get` — GET /user/deposit-pending/{id}
- `reports_summary` — GET /user/summary

### Callbacks (8)
- `callbacks_list` — GET /user/callbacks
- `callbacks_get` — GET /user/callbacks/{id}
- `callbacks_resend` — POST /user/callbacks/resend/{transactionId}
- `callbacks_resend_bulk` — POST /user/callbacks/resend
- `callbacks_resend_webhook` — POST /user/callbacks/resend/webhook/{webhookId}
- `callbacks_resend_webhook_bulk` — POST /user/callbacks/resend/webhook
- `callbacks_create_secret` — POST /user/callbacks/secret
- `callbacks_rotate_secret` — PATCH /user/callbacks/secret/rotate

### MED Infractions (5)
- `infractions_list` — GET /user/infractions
- `infractions_get` — GET /user/infractions/{id}
- `infractions_create_defense` — POST /user/infractions/{id}/defenses (multipart)
- `infractions_list_defenses` — GET /user/infractions/{id}/defenses
- `infractions_get_defense` — GET /user/infractions/{id}/defenses/{defenseId}

¹ Disabled on the hosted server, for the reason above: they answer that the operation is not available there. They work in the local install.

## Conventions enforced

- **Amounts always in BRL decimals** (`99.90`, not `9990`). Note the schema does NOT catch a unit mistake: `9990` is a valid amount and means R$ 9,990.00.
- **`clientReference` required** on all create operations for idempotency.
- **`callbackUrl` optional** on creates: pass it when you have an endpoint to be notified of status changes, or poll with the get tools.
- **Auto-retry on reads only** (`GET`) on 408, 429, 500, 502, 503 and 504, with exponential backoff + jitter (3 attempts max). Creates are never retried.
- **Errors include `errorCode` and `requestId`** — log them and send to support if you need to investigate.

## Sandbox

Point the server at the [sandbox](https://docs.payzu.com.br/docs/pix/ambientes) with a sandbox token:

```json
"env": {
  "PAYZU_TOKEN": "<your-sandbox-token>",
  "PAYZU_API_URL": "https://api.pix.sandbox.payzu.dev/v1"
}
```

All 50 tools work the same in the sandbox, because the routes are the same as in production.

## Links

- Hosted server: https://mcp.payzu.com.br/mcp
- MCP guide: https://docs.payzu.com.br/docs/comece-aqui/mcp
- Documentation: https://docs.payzu.com.br/docs/pix/sobre
- OpenAPI: https://docs.payzu.com.br/openapi/pix.json
- llms-full.txt: https://docs.payzu.com.br/pix/llms-full.txt
- Issues: https://github.com/PayZuAI/payzu-mcp/issues
- Pix SDKs: [`payzu-pix` on npm](https://www.npmjs.com/package/payzu-pix), [`payzu-pix` on PyPI](https://pypi.org/project/payzu-pix/)

## License

MIT
