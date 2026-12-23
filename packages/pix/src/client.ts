import type { AxiosInstance } from 'axios';
import { createHttp, type Connection } from '@payzu/mcp-core/http.js';
import { VERSION } from './version.js';

const READ_ROUTES = [
  '/pix', '/pix/key', '/pix/qr-code/:id', '/proof/:id', '/withdraw', '/withdraw/proof/:id',
  '/internal-transfer', '/user', '/user/balance', '/user/summary', '/user/pix-keys',
  '/user/whitelist/cnpj', '/user/whitelist/pix-key', '/user/webhooks/sent/quantity',
  '/user/webhooks/:id/sent/:callbackId', '/user/infractions/:id/defenses', '/user/infractions/:id/defenses/:defenseId',
  ...['transactions', 'report', 'callbacks', 'bank-statements', 'deposit-pending', 'webhooks', 'infractions']
    .flatMap((name) => [`/user/${name}`, `/user/${name}/:id`]),
];

export function createPixHttp(connection: Connection): AxiosInstance {
  return createHttp({ name: 'payzu-mcp-pix', version: VERSION, readRoutes: READ_ROUTES, ...connection });
}
