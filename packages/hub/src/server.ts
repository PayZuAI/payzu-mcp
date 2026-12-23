import { contractServer } from '@payzu/mcp-core/contract.js';
import { version } from '../package.json';
import tools from './tools.json';

export const createHubServer = contractServer({
  name: 'payzu-mcp-hub',
  title: 'PayZu Conta Hub',
  version,
  tools,
  instructions: [
    'Opera a conta PayZu Conta Hub: cobranças Pix, saques, transferências, depósitos, extrato, chaves Pix, contestações e webhooks.',
    'Todo valor em dinheiro é um número inteiro em centavos: R$ 15,00 é 1500.',
    'Antes de enviar dinheiro, consulte quem recebe com pix_destination e confirme nome e valor com o usuário.',
  ],
});
