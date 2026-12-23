# @payzu/mcp-gateway

MCP server for the [PayZu Gateway](https://docs.payzu.com.br/docs/gateway/sobre) API. Lets any MCP-compatible AI client work with invoices, payment links, plans, subscriptions, customers, disputes and webhooks.

**63 tools**, generated from the public contract. No admin or checkout endpoints.

## Hosted server (no install)

```
https://mcp.payzu.com.br/gateway/mcp
```

Authentication is OAuth: the browser asks for your API key once, and no credential is stored in your client config.

- **Claude (web, desktop, mobile)** — Settings, Connectors, Add custom connector, paste the URL above.
- **Claude Code** — `claude mcp add --transport http payzu-gateway https://mcp.payzu.com.br/gateway/mcp`
- **Cursor / Windsurf / VS Code** — add `{"url": "https://mcp.payzu.com.br/gateway/mcp"}` to your MCP config.

The hosted server exposes 61 tools and does not return money. `invoices_refund` and `disputes_accept` (marked ¹ below) exist only in the local install. The evidence file of `disputes_defend` goes up to about 1.5 MB on the hosted server; larger files need the local install.

## Local install (all 63 tools)

```json
{
  "mcpServers": {
    "payzu-gateway": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-gateway"],
      "env": { "PAYZU_API_KEY": "<your-api-key>" }
    }
  }
}
```

| Variable | Value |
| --- | --- |
| `PAYZU_API_KEY` | API key from the [dashboard](https://docs.payzu.com.br/docs/gateway/chave-de-api). A read-only key works for every query. |
| `PAYZU_API_URL` | Optional. Defaults to `https://api.payzu.io`. |

## Conventions

- **Amounts are integers in cents**: `9990` means R$ 99,90.
- **Card data never goes through the assistant.** No tool accepts a card number, CVV or card token. To get paid by card, send the invoice `url` to the customer or charge a saved card with `invoices_pay`.
- **`idempotency_key`**: repeating a call with the same key does not duplicate the operation.
- **Auto-retry on reads only** (`GET`), on 408, 429, 500, 502, 503 and 504. Other calls are never retried.
- Every tool declares `readOnlyHint` or `destructiveHint`, so clients can tell reads from writes.

## Sandbox

```json
"env": {
  "PAYZU_API_KEY": "<your-sandbox-key>",
  "PAYZU_API_URL": "https://api.gateway.sandbox.payzu.dev"
}
```

## Tools

### Account (1)

- `account_get` — GET /v2/account

### Settings (2)

- `settings_get` — GET /v2/settings
- `settings_update` — PATCH /v2/settings

### Invoices (7)

- `invoices_search` — POST /v2/invoices/search
- `invoices_get` — GET /v2/invoices/{invoice_id}
- `invoices_create` — POST /v2/invoices
- `invoices_pay` — POST /v2/invoices/{invoice_id}/payments
- `invoices_notify` — POST /v2/invoices/{invoice_id}/notifications
- `invoices_cancel` — POST /v2/invoices/{invoice_id}/cancellations
- `invoices_refund` ¹ — POST /v2/invoices/{invoice_id}/refunds

### Payments (2)

- `payments_list` — GET /v2/payments
- `payments_get` — GET /v2/payments/{payment_id}

### Refunds (2)

- `refunds_list` — GET /v2/refunds
- `refunds_get` — GET /v2/refunds/{refund_id}

### Payment links (7)

- `links_search` — POST /v2/links/search
- `links_summary` — GET /v2/links/summary
- `links_get` — GET /v2/links/{link_id}
- `links_create` — POST /v2/links
- `links_update` — PATCH /v2/links/{link_id}
- `links_cancel` — POST /v2/links/{link_id}/cancellations
- `links_reactivate` — POST /v2/links/{link_id}/reactivations

### Plans (6)

- `plans_list` — GET /v2/plans
- `plans_get` — GET /v2/plans/{plan_id}
- `plans_events` — GET /v2/plans/{plan_id}/events
- `plans_create` — POST /v2/plans
- `plans_update` — PATCH /v2/plans/{plan_id}
- `plans_delete` — DELETE /v2/plans/{plan_id}

### Subscriptions (7)

- `subscriptions_search` — POST /v2/subscriptions/search
- `subscriptions_get` — GET /v2/subscriptions/{subscription_id}
- `subscriptions_invoices` — GET /v2/subscriptions/{subscription_id}/invoices
- `subscriptions_create` — POST /v2/subscriptions
- `subscriptions_update` — PATCH /v2/subscriptions/{subscription_id}
- `subscriptions_cancel` — POST /v2/subscriptions/{subscription_id}/cancellations
- `subscriptions_reactivate` — POST /v2/subscriptions/{subscription_id}/reactivations

### Customers (5)

- `customers_search` — POST /v2/customers/search
- `customers_get` — GET /v2/customers/{customer_id}
- `customers_create` — POST /v2/customers
- `customers_update` — PATCH /v2/customers/{customer_id}
- `customers_delete` — DELETE /v2/customers/{customer_id}

### Customer addresses (5)

- `addresses_list` — GET /v2/customers/{customer_id}/addresses
- `addresses_get` — GET /v2/customers/{customer_id}/addresses/{address_id}
- `addresses_create` — POST /v2/customers/{customer_id}/addresses
- `addresses_update` — PATCH /v2/customers/{customer_id}/addresses/{address_id}
- `addresses_delete` — DELETE /v2/customers/{customer_id}/addresses/{address_id}

### Saved cards (3)

- `cards_list` — GET /v2/customers/{customer_id}/cards
- `cards_get` — GET /v2/customers/{customer_id}/cards/{card_id}
- `cards_delete` — DELETE /v2/customers/{customer_id}/cards/{card_id}

### Disputes (5)

- `disputes_list` — GET /v2/disputes
- `disputes_get` — GET /v2/disputes/{dispute_id}
- `disputes_document` — GET /v2/disputes/{dispute_id}/document
- `disputes_defend` — POST /v2/disputes/{dispute_id}/defenses
- `disputes_accept` ¹ — POST /v2/disputes/{dispute_id}/acceptances

### Currencies (3)

- `currencies_list` — GET /v2/currencies/rates
- `currencies_rate` — GET /v2/currencies/{code}/rate
- `currencies_convert` — GET /v2/currencies/{code}/conversion

### Webhooks (8)

- `webhooks_list` — GET /v2/webhooks
- `webhooks_get` — GET /v2/webhooks/{webhook_id}
- `webhooks_create` — POST /v2/webhooks
- `webhooks_update` — PATCH /v2/webhooks/{webhook_id}
- `webhooks_delete` — DELETE /v2/webhooks/{webhook_id}
- `webhooks_rotate_secret` — POST /v2/webhooks/{webhook_id}/secrets
- `webhooks_deliveries` — GET /v2/webhooks/{webhook_id}/deliveries
- `webhooks_retry` — POST /v2/webhooks/{webhook_id}/deliveries/{delivery_id}/retries

## Links

- Documentation: https://docs.payzu.com.br/docs/gateway/sobre
- OpenAPI: https://docs.payzu.com.br/openapi/gateway.json
- Issues: https://github.com/PayZuAI/payzu-mcp/issues

## License

MIT
