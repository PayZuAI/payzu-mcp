#!/usr/bin/env node
import { cleanEnv, str, url } from 'envalid';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createGatewayHttp, createGatewayServer } from './server.js';

const env = cleanEnv(process.env, {
  PAYZU_API_KEY: str({ desc: 'API key from the PayZu Gateway dashboard (gateway.payzu.com.br, Desenvolvedores)' }),
  PAYZU_API_URL: url({ default: 'https://api.payzu.io', desc: 'Base URL of the PayZu Gateway API' }),
});

const http = createGatewayHttp({ token: env.PAYZU_API_KEY, baseUrl: env.PAYZU_API_URL });
await createGatewayServer(http, { enableCashOut: true }).connect(new StdioServerTransport());
