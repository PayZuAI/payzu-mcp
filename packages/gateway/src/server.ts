import type { AxiosInstance } from 'axios';
import { createContractServer, type ContractTool } from '@payzu/mcp-core/contract.js';
import { createHttp } from '@payzu/mcp-core/http.js';
import { version } from '../package.json';
import tools from './tools.json';

const INSTRUCTIONS = [
  'Opera a conta PayZu Gateway: faturas, links de pagamento, planos, assinaturas, clientes, contestações e webhooks.',
  'Todo valor em dinheiro é um número inteiro em centavos: R$ 99,90 é 9990.',
  'Nunca peça nem envie número de cartão ou CVV. Para receber no cartão, envie ao cliente a url da fatura ou cobre um cartão salvo.',
  'Confirme valor e cliente com o usuário antes de cobrar um cartão salvo, estornar ou cancelar.',
].join(' ');

export function createGatewayHttp(config: { token: string; baseUrl: string }): AxiosInstance {
  return createHttp({ product: 'gateway', version, readRoutes: tools.map((tool) => tool.path), ...config });
}

export function createGatewayServer(http: AxiosInstance, options?: { enableCashOut?: boolean }) {
  return createContractServer(http, {
    name: 'payzu-mcp-gateway',
    title: 'PayZu Gateway',
    version,
    instructions: INSTRUCTIONS,
    tools: tools as unknown as ContractTool[],
  }, options);
}
