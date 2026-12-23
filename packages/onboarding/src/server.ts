import { contractServer } from '@payzu/mcp-core/contract.js';
import { version } from '../package.json';
import tools from './tools.json';

export const createOnboardingServer = contractServer({
  name: 'payzu-mcp-onboarding',
  title: 'PayZu Onboarding',
  version,
  tools,
  instructions: [
    'Cria e acompanha pedidos de abertura de conta no PayZu Onboarding: propostas, links da jornada, documentos, autenticação facial e configurações.',
    'O link da jornada abre o cadastro do titular: mostre só a quem pediu. Gerar um link novo invalida o anterior.',
    'Dados e documentos de titulares são pessoais: consulte só o que o usuário pedir.',
    'Confirme com o usuário antes de cancelar uma proposta ou alterar uma configuração.',
  ],
});
