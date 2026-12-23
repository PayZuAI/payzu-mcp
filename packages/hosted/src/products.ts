import type { AxiosInstance } from 'axios';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { createGatewayHttp, createGatewayServer } from '@payzu/mcp-gateway/server.js';
import { createPixHttp } from '@payzu/mcp-pix/client.js';
import { createServer as createPixServer } from '@payzu/mcp-pix/server.js';

/** Cash-out never runs here: one egress IP would defeat the IP allowlist of each account. */
export interface Product {
  key: 'pix' | 'gateway';
  title: string;
  /** Path of every route of the product: empty for Pix, the first one published. */
  prefix: string;
  apiUrl: string;
  /** Read-only route that answers 200 only to a valid credential. */
  accountPath: string;
  docs: string;
  permissions: readonly string[];
  credential: { label: string; url: string; urlLabel: string; helpUrl: string };
  connect(token: string): McpServer | Server;
}

interface ApiUrls {
  pix: string;
  gateway: string;
}

export function createProducts(urls: ApiUrls): Product[] {
  const client = (create: (config: { token: string; baseUrl: string }) => AxiosInstance, baseUrl: string) =>
    (token: string) => create({ token, baseUrl });
  const pixHttp = client(createPixHttp, urls.pix);
  const gatewayHttp = client(createGatewayHttp, urls.gateway);

  return [
    {
      key: 'pix',
      title: 'PayZu Pix',
      prefix: '',
      apiUrl: urls.pix,
      accountPath: '/user',
      docs: 'https://docs.payzu.com.br/docs/comece-aqui/mcp',
      permissions: ['Criar e consultar cobranças Pix', 'Ver saldo, transações e relatórios', 'Acompanhar callbacks e infrações'],
      credential: {
        label: 'Token de API',
        url: 'https://web.payzu.com.br/developers/credentials',
        urlLabel: 'Pegar token',
        helpUrl: 'https://suporte.payzu.com.br/portal/pt-br/kb/articles/api-payzu-acessar-e-administrar-token-de-api-no-dashboard',
      },
      connect: (token) => createPixServer(pixHttp(token)),
    },
    {
      key: 'gateway',
      title: 'PayZu Gateway',
      prefix: '/gateway',
      apiUrl: urls.gateway,
      accountPath: '/v2/account',
      docs: 'https://docs.payzu.com.br/docs/gateway/sobre',
      permissions: [
        'Criar e consultar faturas, links, planos e assinaturas',
        'Cobrar cartões já salvos e enviar faturas aos clientes',
        'Ver e alterar clientes, contestações e webhooks',
      ],
      credential: {
        label: 'Chave de API',
        url: 'https://gateway.payzu.com.br/developers#api-keys',
        urlLabel: 'Pegar chave',
        helpUrl: 'https://docs.payzu.com.br/docs/gateway/chave-de-api',
      },
      connect: (token) => createGatewayServer(gatewayHttp(token)),
    },
  ];
}
