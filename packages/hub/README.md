# @payzu/mcp-hub

MCP server for the [PayZu Conta Hub](https://docs.payzu.com.br/docs/conta-hub/sobre) API. Lets any MCP-compatible AI client charge with Pix, follow deposits and withdrawals, read the statement and manage Pix keys, disputes and webhooks.

It covers every operation of the public contract that acts on the account.

## Hosted server (no install)

```
https://mcp.payzu.com.br/hub/mcp
```

Authentication is OAuth: the browser asks for your `client_id` and `client_secret` once, and no credential is stored in your client config.

- **Claude (web, desktop, mobile)** — Settings, Connectors, Add custom connector, paste the URL above.
- **Claude Code** — `claude mcp add --transport http payzu-hub https://mcp.payzu.com.br/hub/mcp`
- **Cursor / Windsurf / VS Code** — add `{"url": "https://mcp.payzu.com.br/hub/mcp"}` to your MCP config.

The hosted server does not move money out of the account: withdrawals, QR payments, internal transfers and refunds (marked ¹ below) exist only in the local install. A server shared by every customer has a single egress IP, which would defeat the IP list of each credential. For the same reason, a credential that has an IP list works only in the local install.

## Local install (all tools)

```json
{
  "mcpServers": {
    "payzu-hub": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-hub"],
      "env": {
        "PAYZU_CLIENT_ID": "<your-client-id>",
        "PAYZU_CLIENT_SECRET": "<your-client-secret>"
      }
    }
  }
}
```

| Variable | Value |
| --- | --- |
| `PAYZU_CLIENT_ID` | `client_id` of the integration credential, created in the [dashboard](https://hub.payzu.com.br/settings/tokens). |
| `PAYZU_CLIENT_SECRET` | `client_secret` of the same credential. Its scopes decide which tools work. |
| `PAYZU_API_URL` | Optional. Defaults to `https://api.hub.payzu.com.br/api/v1`. |

Conta Hub has no sandbox: every call acts on the real account.

## Conventions

- **Amounts are integers in cents**: `1500` means R$ 15,00.
- **`idempotency_key`** is required by every tool that takes money out: repeating a call with the same key does not duplicate the operation.
- Receipts come back as a PDF resource.
- **Auto-retry on reads only** (`GET`), on 408, 429, 500, 502, 503 and 504. Other calls are never retried.
- Every tool declares `readOnlyHint` or `destructiveHint`, so clients can tell reads from writes.

## Tools

<!-- tools -->
| Tool | Operation |
|---|---|
| `account_get` | GET /transactions/account |
| `account_balance` | GET /transactions/balance |
| `account_statement` | GET /transactions/statement |
| `account_limits` | GET /transactions/limits |
| `account_metrics` | GET /transactions/metrics |
| `charges_create` | POST /transactions/payment |
| `charges_list` | GET /transactions/payment |
| `charges_get` | GET /transactions/payment/{paymentId} |
| `charges_receipt` | GET /transactions/payment/{paymentId}/receipt |
| `charges_cancel` | POST /transactions/payment/{paymentId}/cancel |
| `charges_refund` ¹ | POST /transactions/payment/{paymentId}/refund |
| `deposits_list` | GET /transactions/deposit |
| `deposits_get` | GET /transactions/deposit/{depositId} |
| `deposits_receipt` | GET /transactions/deposit/{depositId}/receipt |
| `deposits_refund` ¹ | POST /transactions/deposit/{depositId}/refund |
| `withdrawals_create` ¹ | POST /transactions/withdraw |
| `withdrawals_list` | GET /transactions/withdraw |
| `withdrawals_get` | GET /transactions/withdraw/{withdrawId} |
| `withdrawals_receipt` | GET /transactions/withdraw/{withdrawId}/receipt |
| `pix_destination` | POST /transactions/pix/destination |
| `pix_decode` | POST /transactions/pix/decode |
| `pix_pay_qr` ¹ | POST /transactions/pix/qr-payments |
| `pix_keys_list` | GET /transactions/pix-keys |
| `pix_keys_create` | POST /transactions/pix-keys |
| `pix_keys_set_default` | PUT /transactions/pix-keys/{pixKeyId}/default |
| `pix_keys_delete` | DELETE /transactions/pix-keys/{pixKeyId} |
| `transfers_create` ¹ | POST /transactions/internal-transfer |
| `transfers_list` | GET /transactions/internal-transfer |
| `transfers_get` | GET /transactions/internal-transfer/{transferId} |
| `transfers_receipt` | GET /transactions/internal-transfer/{transferId}/receipt |
| `infractions_list` | GET /transactions/infractions |
| `infractions_get` | GET /transactions/infractions/{protocol} |
| `webhooks_list` | GET /transactions/webhooks |
| `webhooks_create` | POST /transactions/webhooks |
| `webhooks_update` | PUT /transactions/webhooks/{webhookId} |
| `webhooks_delete` | DELETE /transactions/webhooks/{webhookId} |
| `webhooks_rotate_secret` | POST /transactions/webhooks/{webhookId}/rotate-secret |
| `webhook_deliveries_list` | GET /transactions/webhooks/deliveries |
| `webhook_deliveries_get` | GET /transactions/webhooks/deliveries/{deliveryId} |
| `webhook_deliveries_resend` | POST /transactions/webhooks/deliveries/{deliveryId}/resend |
| `callback_secret_get` | GET /transactions/callback-secret |
| `callback_secret_create` | POST /transactions/callback-secret |
| `callback_secret_rotate` | POST /transactions/callback-secret/rotate |
<!-- /tools -->

¹ Local install only.

## Links

- Documentation: https://docs.payzu.com.br/docs/conta-hub/sobre
- OpenAPI: https://docs.payzu.com.br/openapi/conta-hub.json
- Issues: https://github.com/PayZuAI/payzu-mcp/issues

## License

MIT
