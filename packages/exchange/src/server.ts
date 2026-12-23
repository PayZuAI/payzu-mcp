import { contractServer } from '@payzu/mcp-core/contract.js';
import { version } from '../package.json';
import tools from './tools.json';

export const createExchangeServer = contractServer({
  name: 'payzu-mcp-exchange',
  title: 'PayZu Câmbio',
  version,
  tools,
  instructions: [
    'Opera a conta PayZu Câmbio: saldos, depósitos em reais, cotações e compras de USDT, carteiras e saques.',
    'Valor em dinheiro é texto com número inteiro. Reais vão em centavos: "150000" é R$ 1.500,00. USDT vai em unidades de 0,00000001: "10000000000" é 100 USDT.',
    'Antes de comprar ou sacar, mostre a cotação e confirme valor, rede e carteira com o usuário.',
  ],
});
