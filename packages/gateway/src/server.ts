import { contractServer } from '@payzu/mcp-core/contract.js';
import { version } from '../package.json';
import tools from './tools.json';

export const createGatewayServer = contractServer({
  name: 'payzu-mcp-gateway',
  title: 'PayZu Gateway',
  version,
  tools,
  instructions: [
    'Opera a conta PayZu Gateway: faturas, links de pagamento, planos, assinaturas, clientes, contestações e webhooks.',
    'Todo valor em dinheiro é um número inteiro em centavos: R$ 99,90 é 9990.',
    'Ao criar um link de pagamento ou um plano, informe os meios aceitos em payment_methods.',
    'Nunca peça nem envie número de cartão ou CVV. Para receber no cartão, envie ao cliente a url da fatura ou cobre um cartão salvo.',
    'Confirme valor e cliente com o usuário antes de cobrar um cartão salvo, estornar ou cancelar.',
  ],
});
