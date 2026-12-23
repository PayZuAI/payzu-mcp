#!/usr/bin/env node
import assert from 'node:assert/strict';
import { smokeContract } from '../../core/scripts/smoke-contract.mjs';

await smokeContract({
  env: (apiUrl) => ({ PAYZU_API_KEY: 'fixture-key', PAYZU_API_URL: apiUrl }),
  authorization: 'Bearer fixture-key',
  async check(call) {
    const list = await call('payments_list', { limit: 5, status: 'paid' });
    assert.equal(list.sent.route, 'GET /v2/payments?limit=5&status=paid');
    assert.equal(list.sent.body, '');

    const pay = await call('invoices_pay', { invoice_id: 'in_1', method: 'pix', idempotency_key: 'pedido-1' });
    assert.deepEqual(JSON.parse(pay.sent.body), { method: 'pix' });
    assert.match((await call('invoices_pay', { invoice_id: 'in_1', method: 'credit_card', cvv: '123', idempotency_key: 'a' })).text, /não aceita: cvv/);

    const removed = await call('plans_delete', { plan_id: 'plan_1' }, { status: 204 });
    assert.equal(JSON.parse(removed.text).ok, true);

    const document = { filename: 'nota.pdf', base64: Buffer.from('%PDF').toString('base64') };
    const defense = await call('disputes_defend', { dispute_id: 'dp_1', reason: 'Entregue', document });
    assert.match(defense.sent.headers['content-type'], /^multipart\/form-data; boundary=/);
    assert.match(defense.sent.body, /name="document"; filename="nota\.pdf"[\s\S]*%PDF/);

    const file = await call('disputes_document', { dispute_id: 'dp_1' }, { type: 'application/pdf', body: '%PDF' });
    assert.equal(file.content.resource.mimeType, 'application/pdf');
    assert.equal(Buffer.from(file.content.resource.blob, 'base64').toString(), '%PDF');

    const refused = await call('invoices_create', { description: 'x', idempotency_key: 'a' }, {
      status: 400,
      body: JSON.stringify({ message: 'Inválido', code: 'PZ001', details: [{ field: 'amount', message: 'Obrigatório' }] }),
    });
    assert.equal(refused.result.isError, true);
    assert.equal(refused.text, '[400] Inválido (code=PZ001) [{"field":"amount","message":"Obrigatório"}]');
  },
});
