#!/usr/bin/env node
import assert from 'node:assert/strict';
import { smokeContract } from '../../core/scripts/smoke-contract.mjs';

await smokeContract({
  env: (apiUrl) => ({ PAYZU_CLIENT_ID: 'fixture-id', PAYZU_CLIENT_SECRET: 'fixture-secret', PAYZU_API_URL: apiUrl }),
  authorization: `Basic ${btoa('fixture-id:fixture-secret')}`,
  async check(call) {
    const receipt = await call('charges_receipt', { paymentId: 'pay_1' }, {
      body: JSON.stringify({ filename: 'comprovante.pdf', contentType: 'application/pdf', fileBase64: btoa('%PDF') }),
    });
    assert.deepEqual(receipt.content.resource, { uri: 'payzu-mcp-hub://transactions/payment/pay_1/receipt', mimeType: 'application/pdf', blob: btoa('%PDF') });
  },
});
