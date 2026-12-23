import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Connection } from '@payzu/mcp-core/http.js';
import { createPixHttp } from './client.js';
import { registerPixTools } from './tools/pix.js';
import { registerWithdrawalTools } from './tools/withdrawals.js';
import { registerInternalTransferTools } from './tools/internal_transfer.js';
import { registerAccountTools } from './tools/account.js';
import { registerReportsTools } from './tools/reports.js';
import { registerCallbacksTools } from './tools/callbacks.js';
import { registerInfractionsTools } from './tools/infractions.js';
import { registerWebhookTools } from './tools/webhooks.js';
import { registerRefundTools } from './tools/refund.js';
import { VERSION } from './version.js';

/** `local` adds the tools that take money out of the account, which a shared server must not offer. */
export function createPixServer(connection: Connection, { local = false }: { local?: boolean } = {}) {
  const http = createPixHttp(connection);
  const server = new McpServer({
    name: 'payzu-mcp-pix',
    title: 'PayZu Pix',
    version: VERSION,
  });

  registerPixTools(server, http);
  registerAccountTools(server, http);
  registerReportsTools(server, http);
  registerCallbacksTools(server, http);
  registerInfractionsTools(server, http);
  registerWebhookTools(server, http);
  registerWithdrawalTools(server, http, local);
  registerInternalTransferTools(server, http, local);
  registerRefundTools(server, http, local);

  return server;
}
