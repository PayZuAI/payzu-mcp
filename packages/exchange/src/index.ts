#!/usr/bin/env node
import { cleanEnv, str, url } from 'envalid';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createExchangeServer } from './server.js';

const env = cleanEnv(process.env, {
  PAYZU_API_KEY: str({ desc: 'API key from the PayZu Câmbio dashboard (exchange.payzu.com.br, Desenvolvedores)' }),
  PAYZU_API_URL: url({ default: 'https://api.exchange.payzu.com.br', desc: 'Base URL of the PayZu Câmbio API' }),
});

const connection = { authorization: `Bearer ${env.PAYZU_API_KEY}`, baseUrl: env.PAYZU_API_URL };
await createExchangeServer(connection, { local: true }).connect(new StdioServerTransport());
