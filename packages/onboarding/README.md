# @payzu/mcp-onboarding

MCP server for the [PayZu Onboarding](https://docs.payzu.com.br/docs/onboarding/sobre) API. Lets any MCP-compatible AI client open account proposals, follow the journey of each holder, read the documents and run face authentications.

It covers every operation of the public contract that acts on your organization.

## Hosted server (no install)

```
https://mcp.payzu.com.br/onboarding/mcp
```

Authentication is OAuth: the browser asks for your organization's [API key](https://docs.payzu.com.br/docs/onboarding/mcp#chave-de-api) once, and no credential is stored in your client config.

- **Claude (web, desktop, mobile)** — Settings, Connectors, Add custom connector, paste the URL above.
- **Claude Code** — `claude mcp add --transport http payzu-onboarding https://mcp.payzu.com.br/onboarding/mcp`
- **Cursor / Windsurf / VS Code** — add `{"url": "https://mcp.payzu.com.br/onboarding/mcp"}` to your MCP config.

The hosted server has every tool and always runs in production. For the sandbox, use the local install.

## Local install

```json
{
  "mcpServers": {
    "payzu-onboarding": {
      "command": "npx",
      "args": ["-y", "@payzu/mcp-onboarding"],
      "env": {
        "PAYZU_ONBOARDING_AUDIENCE": "<your-organization-id>"
      }
    }
  }
}
```

| Variable | Value |
| --- | --- |
| `PAYZU_ONBOARDING_AUDIENCE` | Id of your organization (`tenant`), given by PayZu. In the sandbox, `sandbox`. |
| `PAYZU_API_URL` | Optional. Defaults to `https://api.abrirconta.payzu.com.br`. |
| `PAYZU_ONBOARDING_GOOGLE_AUDIENCE` | Optional. Audience of the Google ID token, when PayZu gave you one. Defaults to `PAYZU_API_URL`. |

## Google service account

In the local install, the API identifies your organization by a [Google service account authorized by PayZu](https://docs.payzu.com.br/docs/onboarding/autenticacao). The server gets and renews the token by itself, from the credentials of the machine it runs on:

- **Your computer**: `gcloud auth application-default login --impersonate-service-account=<account>@<project>.iam.gserviceaccount.com`
- **Google Cloud**: nothing to configure, it uses the service account of the machine.
- **Elsewhere**: `GOOGLE_APPLICATION_CREDENTIALS` with the path of the credentials file.

## Conventions

- **`clientCode`** (proposals) and **`external_id`** (face authentications) identify your request: repeating a call with the same value does not duplicate it.
- **The journey link opens the holder's registration.** No read returns it, and issuing a new one disables the previous one.
- **Auto-retry on reads only** (`GET`), on 408, 429, 500, 502, 503 and 504. Other calls are never retried.
- Every tool declares `readOnlyHint` or `destructiveHint`, so clients can tell reads from writes.

## Sandbox

Any Google service account works in the sandbox.

```json
"env": {
  "PAYZU_ONBOARDING_AUDIENCE": "sandbox",
  "PAYZU_API_URL": "https://api.onboarding.sandbox.payzu.dev"
}
```

## Tools

<!-- tools -->
| Tool | Operation |
|---|---|
| `proposals_create` | POST /v1/proposals |
| `proposals_list` | GET /v1/proposals |
| `proposals_get` | POST /v1/proposals/lookup |
| `proposals_journey` | GET /v1/proposals/{id}/journey |
| `proposals_files` | GET /v1/proposals/{id}/files |
| `proposals_issue_link` | POST /v1/proposals/{id}/actions/issue-link |
| `proposals_cancel` | POST /v1/proposals/{id}/actions/cancel |
| `face_authentications_create` | POST /v1/face/authentications |
| `face_authentications_list` | GET /v1/face/authentications |
| `face_authentications_get` | GET /v1/face/authentications/{authenticationId} |
| `embed_settings_get` | GET /v1/settings/embed |
| `embed_settings_update` | PUT /v1/settings/embed |
| `domain_settings_get` | GET /v1/settings/domain |
| `domain_settings_update` | PUT /v1/settings/domain |
| `domain_settings_delete` | DELETE /v1/settings/domain |
<!-- /tools -->

## Links

- Documentation: https://docs.payzu.com.br/docs/onboarding/sobre
- OpenAPI: https://docs.payzu.com.br/openapi/onboarding.yaml
- Issues: https://github.com/PayZuAI/payzu-mcp/issues

## License

MIT
