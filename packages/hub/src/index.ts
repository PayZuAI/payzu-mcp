#!/usr/bin/env node
import { cleanEnv, str, url } from 'envalid';
import { basicToken } from '@payzu/mcp-core/http.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createHubServer } from './server.js';

const env = cleanEnv(process.env, {
  PAYZU_CLIENT_ID: str({ desc: 'client_id of the integration credential' }),
  PAYZU_CLIENT_SECRET: str({ desc: 'client_secret of the integration credential' }),
  PAYZU_API_URL: url({ default: 'https://api.hub.payzu.com.br/api/v1', desc: 'Base URL of the PayZu Conta Hub API' }),
});

const connection = { authorization: `Basic ${basicToken(env.PAYZU_CLIENT_ID, env.PAYZU_CLIENT_SECRET)}`, baseUrl: env.PAYZU_API_URL };
await createHubServer(connection, { local: true }).connect(new StdioServerTransport());
