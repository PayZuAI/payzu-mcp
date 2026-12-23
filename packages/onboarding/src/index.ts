#!/usr/bin/env node
import { cleanEnv, str, url } from 'envalid';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { AccountOpening } from '@payzu/onboarding';
import { createOnboardingServer } from './server.js';

const env = cleanEnv(process.env, {
  PAYZU_ONBOARDING_AUDIENCE: str({ desc: 'Id of your organization (tenant). In the sandbox, "sandbox"' }),
  PAYZU_API_URL: url({ default: 'https://api.abrirconta.payzu.com.br', desc: 'Base URL of the PayZu Onboarding API' }),
  PAYZU_ONBOARDING_GOOGLE_AUDIENCE: str({ default: '', desc: 'Audience of the Google ID token, when PayZu gave you one. Defaults to PAYZU_API_URL' }),
});

const baseUrl = env.PAYZU_API_URL;
const googleAudience = env.PAYZU_ONBOARDING_GOOGLE_AUDIENCE || baseUrl;
const { token } = new AccountOpening({ baseUrl, audience: env.PAYZU_ONBOARDING_AUDIENCE, auth: { google: { audience: googleAudience } } });

const connection = { authorization: async () => `Bearer ${await token()}`, baseUrl };
await createOnboardingServer(connection, { local: true }).connect(new StdioServerTransport());
