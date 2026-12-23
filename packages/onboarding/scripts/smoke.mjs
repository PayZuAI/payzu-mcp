#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { smokeContract } from '../../core/scripts/smoke-contract.mjs';

const home = mkdtempSync(join(tmpdir(), 'payzu-mcp-'));
const seen = { googleAudience: undefined, exchanges: 0 };

/** Google metadata server and the token exchange, so the test never uses a real Google account. */
function route({ url }) {
  if (url.startsWith('/computeMetadata/')) {
    seen.googleAudience = new URL(url, 'http://metadata').searchParams.get('audience') ?? seen.googleAudience;
    return { status: 200, type: 'text/plain', body: 'fixture-id-token', headers: { 'metadata-flavor': 'Google' } };
  }
  if (url !== '/oauth/token') return undefined;
  seen.exchanges += 1;
  return { status: 200, type: 'application/json', body: '{"access_token":"fixture-access","expires_in":900}' };
}

try {
  await smokeContract({
    env: (apiUrl) => ({
      PAYZU_ONBOARDING_AUDIENCE: 'sandbox',
      PAYZU_API_URL: apiUrl,
      GCE_METADATA_HOST: new URL(apiUrl).host,
      HOME: home,
      CLOUDSDK_CONFIG: home,
    }),
    authorization: 'Bearer fixture-access',
    route,
    async check(call) {
      const list = await call('proposals_list', { status: ['CREATED', 'APPROVED'] });
      assert.equal(list.sent.route, 'GET /v1/proposals?status=CREATED&status=APPROVED', 'lista com a chave repetida');

      const refused = await call('proposals_get', {}, {
        status: 422,
        type: 'application/problem+json',
        body: JSON.stringify({ title: 'Inválido', detail: 'Informe um identificador.', code: 'invalid_request' }),
      });
      assert.equal(refused.text, '[422] Informe um identificador. (code=invalid_request)');
      assert.equal(seen.exchanges, 1, 'o token vale até perto do vencimento');
      assert.match(seen.googleAudience, /^http:\/\/127\.0\.0\.1:\d+$/);
    },
  });
} finally {
  rmSync(home, { recursive: true });
}
