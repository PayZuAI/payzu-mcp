import type { AxiosInstance } from 'axios';
import { createHttp } from '@payzu/mcp-core/http.js';
import { VERSION } from './version.js';

const READ_ROUTES = [
  '/pix', '/pix/key', '/pix/qr-code/:id', '/proof/:id', '/withdraw', '/withdraw/proof/:id',
  '/internal-transfer', '/user', '/user/balance', '/user/summary', '/user/pix-keys',
  '/user/whitelist/cnpj', '/user/whitelist/pix-key', '/user/webhooks/sent/quantity',
  '/user/webhooks/:id/sent/:callbackId', '/user/infractions/:id/defenses', '/user/infractions/:id/defenses/:defenseId',
  ...['transactions', 'report', 'callbacks', 'bank-statements', 'deposit-pending', 'webhooks', 'infractions']
    .flatMap((name) => [`/user/${name}`, `/user/${name}/:id`]),
];

export function createPixHttp(config: { token: string; baseUrl: string }): AxiosInstance {
  return createHttp({ product: 'pix', version: VERSION, readRoutes: READ_ROUTES, ...config });
}
