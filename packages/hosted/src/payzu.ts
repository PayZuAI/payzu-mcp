import { cleanEnv, url } from 'envalid';
import { createExchangeServer } from '@payzu/mcp-exchange/server.js';
import { createGatewayServer } from '@payzu/mcp-gateway/server.js';
import { createHubServer } from '@payzu/mcp-hub/server.js';
import { createOnboardingServer } from '@payzu/mcp-onboarding/server.js';
import { createPixServer } from '@payzu/mcp-pix/server.js';
import type { Brand } from './brand.js';

const env = cleanEnv(process.env, {
  MCP_PUBLIC_URL: url({ default: 'https://mcp.payzu.com.br', desc: 'Public address of this server (OAuth issuer)' }),
  PAYZU_PIX_API_URL: url({ default: 'https://api.pix.payzu.com.br/v1' }),
  PAYZU_GATEWAY_API_URL: url({ default: 'https://api.payzu.io' }),
  PAYZU_EXCHANGE_API_URL: url({ default: 'https://api.exchange.payzu.com.br' }),
  PAYZU_HUB_API_URL: url({ default: 'https://api.hub.payzu.com.br/api/v1' }),
  PAYZU_ONBOARDING_API_URL: url({ default: 'https://api.abrirconta.payzu.com.br' }),
});

export const payzu: Brand = {
  key: 'payzu',
  name: 'PayZu',
  publicUrl: env.MCP_PUBLIC_URL,
  home: 'https://ia.payzu.com.br/',
  color: { light: '147 64% 42%', dark: '147 77% 61%' },
  panel: {
    title: 'Pagamentos inteligentes',
    text: 'Conectamos empresas, pessoas e inteligência para tornar cada pagamento mais simples e seguro.',
    signature: 'PayZu · O futuro dos pagamentos digitais',
  },
  products: [
    {
      key: 'pix',
      title: 'PayZu Pix',
      prefix: '',
      apiUrl: env.PAYZU_PIX_API_URL,
      accountPath: '/user',
      docs: 'https://docs.payzu.com.br/docs/pix/mcp',
      permissions: ['Criar e consultar cobranças Pix', 'Ver saldo, transações e relatórios', 'Acompanhar callbacks e infrações'],
      credential: {
        scheme: 'Bearer',
        fields: [{ name: 'token', label: 'Token de API' }],
        url: 'https://web.payzu.com.br/developers/credentials',
        urlLabel: 'Pegar token',
        helpUrl: 'https://suporte.payzu.com.br/portal/pt-br/kb/articles/api-payzu-acessar-e-administrar-token-de-api-no-dashboard',
      },
      createServer: createPixServer,
    },
    {
      key: 'gateway',
      title: 'PayZu Gateway',
      prefix: '/gateway',
      apiUrl: env.PAYZU_GATEWAY_API_URL,
      accountPath: '/v2/account',
      docs: 'https://docs.payzu.com.br/docs/gateway/mcp',
      permissions: [
        'Criar e consultar faturas, links, planos e assinaturas',
        'Cobrar cartões já salvos e enviar faturas aos clientes',
        'Ver e alterar clientes, contestações e webhooks',
      ],
      credential: {
        scheme: 'Bearer',
        fields: [{ name: 'token', label: 'Chave de API' }],
        url: 'https://gateway.payzu.com.br/developers#api-keys',
        urlLabel: 'Pegar chave',
        helpUrl: 'https://docs.payzu.com.br/docs/gateway/chave-de-api',
      },
      createServer: createGatewayServer,
    },
    {
      key: 'exchange',
      title: 'PayZu Câmbio',
      prefix: '/exchange',
      apiUrl: env.PAYZU_EXCHANGE_API_URL,
      accountPath: '/v1/api-key',
      docs: 'https://docs.payzu.com.br/docs/cambio/mcp',
      permissions: [
        'Ver saldos, movimentações e dados para depósito',
        'Cotar compras e saques de USDT',
        'Ver, renomear e excluir carteiras cadastradas',
      ],
      credential: {
        scheme: 'Bearer',
        fields: [{ name: 'token', label: 'Chave de API' }],
        url: 'https://exchange.payzu.com.br/developers',
        urlLabel: 'Pegar chave',
        helpUrl: 'https://docs.payzu.com.br/docs/cambio/chave-de-api',
      },
      createServer: createExchangeServer,
    },
    {
      key: 'hub',
      title: 'PayZu Conta Hub',
      prefix: '/hub',
      apiUrl: env.PAYZU_HUB_API_URL,
      accountPath: '/transactions/account',
      docs: 'https://docs.payzu.com.br/docs/conta-hub/mcp',
      permissions: [
        'Criar, consultar e cancelar cobranças Pix',
        'Ver saldo, extrato, saques, depósitos e transferências',
        'Gerenciar chaves Pix e webhooks',
      ],
      credential: {
        scheme: 'Basic',
        fields: [{ name: 'account_client_id', label: 'client_id' }, { name: 'account_client_secret', label: 'client_secret' }],
        url: 'https://hub.payzu.com.br/settings/tokens',
        urlLabel: 'Pegar credencial',
        helpUrl: 'https://docs.payzu.com.br/docs/conta-hub/autenticacao',
      },
      createServer: createHubServer,
    },
    {
      key: 'onboarding',
      title: 'PayZu Onboarding',
      prefix: '/onboarding',
      apiUrl: env.PAYZU_ONBOARDING_API_URL,
      accountPath: '/v1/settings/embed',
      docs: 'https://docs.payzu.com.br/docs/onboarding/mcp',
      permissions: [
        'Criar, consultar e cancelar propostas de abertura de conta',
        'Ver os documentos enviados e iniciar autenticações faciais',
        'Alterar o domínio próprio e as páginas autorizadas',
      ],
      credential: {
        scheme: 'Bearer',
        fields: [{ name: 'token', label: 'Chave de API' }],
        url: 'https://docs.payzu.com.br/docs/onboarding/mcp#chave-de-api',
        urlLabel: 'Pedir chave',
        helpUrl: 'https://docs.payzu.com.br/docs/onboarding/mcp',
      },
      createServer: createOnboardingServer,
    },
  ],
};
