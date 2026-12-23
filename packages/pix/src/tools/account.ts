import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AxiosInstance } from 'axios';
import { ok, fail, toQuery, READ_ONLY } from '@payzu/mcp-core/results.js';
import { docBase } from '../docs.js';
import { Limit } from '../schemas.js';

const allowlistFilters = {
  active: z.boolean().optional().describe('true: só os ativos; false: só os inativos.'),
  from: z.string().optional().describe('Cadastrados a partir de, ISO 8601.'),
  to: z.string().optional().describe('Cadastrados até, ISO 8601.'),
  cursor: z.string().optional().describe('Cursor da próxima página, devolvido em pageInfo.'),
  limit: Limit.optional(),
};

export function registerAccountTools(server: McpServer, http: AxiosInstance) {
  server.registerTool(
    'account_profile',
    {
      title: 'Perfil da conta',
      annotations: READ_ONLY,
      description: `Retorna o perfil, as permissões, os limites e as regras de tarifa da conta autenticada. Doc: ${docBase}/get-user`,
      inputSchema: {},
    },
    async () => {
      try {
        const { data } = await http.get('/user');
        const { id, role, ...profile } = (data ?? {}) as Record<string, unknown>;
        return ok(profile);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    'account_balance',
    {
      title: 'Saldo da conta',
      annotations: READ_ONLY,
      description: `Retorna o saldo disponível e o saldo bloqueado da conta autenticada. Doc: ${docBase}/get-user-balance`,
      inputSchema: {},
    },
    async () => {
      try {
        const { data } = await http.get('/user/balance');
        return ok(data);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    'account_pix_key',
    {
      title: 'Chave Pix da conta',
      annotations: READ_ONLY,
      description: `Retorna a chave Pix de recebimento da conta autenticada, com o titular e a instituição. Para consultar a chave de um terceiro, use withdraw_dict. Doc: ${docBase}/get-user-pix-keys`,
      inputSchema: {},
    },
    async () => {
      try {
        const { data } = await http.get('/user/pix-keys');
        return ok(data);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    'account_allowed_cnpjs',
    {
      title: 'CNPJs autorizados',
      annotations: READ_ONLY,
      description: `Lista os CNPJs autorizados na lista de permissão da conta. Doc: ${docBase}/get-user-whitelist-cnpj`,
      inputSchema: allowlistFilters,
    },
    async (args) => {
      try {
        const { data } = await http.get('/user/whitelist/cnpj', { params: toQuery(args) });
        return ok(data);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    'account_allowed_pix_keys',
    {
      title: 'Chaves Pix autorizadas',
      annotations: READ_ONLY,
      description: `Lista as chaves Pix autorizadas na lista de permissão da conta. Doc: ${docBase}/get-user-whitelist-pix-key`,
      inputSchema: allowlistFilters,
    },
    async (args) => {
      try {
        const { data } = await http.get('/user/whitelist/pix-key', { params: toQuery(args) });
        return ok(data);
      } catch (e) {
        return fail(e);
      }
    },
  );
}
