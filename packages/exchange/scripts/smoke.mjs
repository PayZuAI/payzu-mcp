#!/usr/bin/env node
import assert from 'node:assert/strict';
import { smokeContract } from '../../core/scripts/smoke-contract.mjs';

await smokeContract({
  env: (apiUrl) => ({ PAYZU_API_KEY: 'fixture-key', PAYZU_API_URL: apiUrl }),
  authorization: 'Bearer fixture-key',
  async check(call) {
    const list = await call('activity_list', { kind: ['buy', 'withdrawal'] });
    assert.equal(list.sent.route, 'GET /v1/activity?kind=buy,withdrawal', 'lista separada por vírgula');

    const refused = await call('balances_get', {}, { status: 403, body: '{"error":{"code":"ip_not_allowed","requestId":"req_1"}}' });
    assert.equal(refused.text, '[403] Request failed with status code 403 (code=ip_not_allowed, requestId=req_1)');
  },
});
