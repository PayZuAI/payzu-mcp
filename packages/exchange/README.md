# @payzu/mcp-exchange

MCP server for the [PayZu Câmbio](https://docs.payzu.com.br/docs/cambio/sobre) API. Lets any MCP-compatible AI client check balances and deposits, quote and buy USDT, manage wallets and withdraw.

It covers every operation of the public contract.

## Hosted server (no install)

```
https://mcp.payzu.com.br/exchange/mcp
```

Authentication is OAuth: the browser asks for your API key once, and no credential is stored in your client config.

- **Claude (web, desktop, mobile)** — Settings, Connectors, Add custom connector, paste the URL above.
- **Claude Code** — `claude mcp add --transport http payzu-exchange https://mcp.payzu.com.br/exchange/mcp`
- **Cursor / Windsurf / VS Code** — add `{"url": "https://mcp.payzu.com.br/exchange/mcp"}` to your MCP config.

The hosted server does not buy, withdraw or register wallets (marked ¹ below). Those calls need a key with allowed IPs, and a server shared by every customer has a single egress IP, which would defeat that protection. A key that already has an IP list works only in the local install.

## Local install (all tools)

```json
{
  "mcpServers": {
    "payzu-exchange": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-exchange"],
      "env": {
        "PAYZU_API_KEY": "<your-api-key>"
      }
    }
  }
}
```

| Variable | Value |
| --- | --- |
| `PAYZU_API_KEY` | API key from the [dashboard](https://docs.payzu.com.br/docs/cambio/chave-de-api). To buy, withdraw or register wallets, add the public IP of this machine to the key. |
| `PAYZU_API_URL` | Optional. Defaults to `https://api.exchange.payzu.com.br`. |

## Conventions

- **Amounts are integer strings.** BRL goes in cents (`"150000"` is R$ 1.500,00) and USDT in units of 0.00000001 (`"10000000000"` is 100 USDT).
- **`idempotency_key`** is required to buy, withdraw and register a wallet: repeating a call with the same key does not duplicate the operation.
- **Auto-retry on reads only** (`GET`), on 408, 429, 500, 502, 503 and 504. Other calls are never retried.
- Every tool declares `readOnlyHint` or `destructiveHint`, so clients can tell reads from writes.

## Sandbox

```json
"env": {
  "PAYZU_API_KEY": "<your-sandbox-key>",
  "PAYZU_API_URL": "https://api.exchange.sandbox.payzu.dev"
}
```

## Tools

<!-- tools -->
| Tool | Operation |
|---|---|
| `api_key_get` | GET /v1/api-key |
| `balances_get` | GET /v1/balances |
| `deposit_instructions_get` | GET /v1/deposit-instructions |
| `activity_list` | GET /v1/activity |
| `activity_get` | GET /v1/activity/{code} |
| `buys_quote` | POST /v1/buy-quotes |
| `buys_create` ¹ | POST /v1/buys |
| `buys_get` | GET /v1/buys/{code} |
| `withdrawals_quote` | POST /v1/withdrawal-quotes |
| `withdrawals_create` ¹ | POST /v1/withdrawals |
| `withdrawals_get` | GET /v1/withdrawals/{code} |
| `wallets_list` | GET /v1/wallets |
| `wallets_create` ¹ | POST /v1/wallets |
| `wallets_get` | GET /v1/wallets/{walletId} |
| `wallets_rename` | PATCH /v1/wallets/{walletId} |
| `wallets_delete` | DELETE /v1/wallets/{walletId} |
<!-- /tools -->

¹ Local install only.

## Links

- Documentation: https://docs.payzu.com.br/docs/cambio/sobre
- OpenAPI: https://docs.payzu.com.br/openapi/cambio.json
- Issues: https://github.com/PayZuAI/payzu-mcp/issues

## License

MIT
