# PayZu MCP servers: guide for AI agents

PayZu is a Brazilian payments company. This repository is the source of its MCP servers.

## To use a server

Read the guide of the product. It has how to connect, the rules for money, the calls for each task and the error codes.

| Product | Package | Guide |
|---|---|---|
| Pix | `@payzu/mcp-pix` | https://raw.githubusercontent.com/payzu/payzu-pix-mcp/main/AGENTS.md |
| Gateway | `@payzu/mcp-gateway` | https://raw.githubusercontent.com/payzu/payzu-gateway-mcp/main/AGENTS.md |
| Câmbio | `@payzu/mcp-exchange` | https://raw.githubusercontent.com/payzu/payzu-exchange-mcp/main/AGENTS.md |
| Conta Hub | `@payzu/mcp-hub` | https://raw.githubusercontent.com/payzu/payzu-hub-mcp/main/AGENTS.md |
| Onboarding | `@payzu/mcp-onboarding` | https://raw.githubusercontent.com/payzu/payzu-onboarding-mcp/main/AGENTS.md |

## To change this repository

- Each product is a package in `packages/`. `packages/core` is shared, and `packages/hosted` is the online server.
- `packages/{gateway,exchange,hub,onboarding}/operations.json` says which API operations become tools. `pnpm sync` updates the contracts.
- Before sending: `pnpm install && pnpm build && pnpm test`.
- A new version changes `version` in the `package.json` of the package and has a `## X.Y.Z` section in its `CHANGELOG.md`.
