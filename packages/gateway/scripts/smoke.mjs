#!/usr/bin/env node
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const definitions = JSON.parse(readFileSync('src/tools.json', 'utf8'));
const calls = [];
const reply = { status: 200, type: 'application/json', body: '{"ok":true}' };

const api = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  calls.push({ route: `${req.method} ${req.url}`, headers: req.headers, body: Buffer.concat(chunks).toString() });
  res.writeHead(reply.status, { 'content-type': reply.type });
  res.end(reply.status === 204 ? undefined : reply.body);
});
api.listen(0, '127.0.0.1');
await once(api, 'listening');

const client = new Client({ name: 'smoke', version: '0.0.0' });
await client.connect(new StdioClientTransport({
  command: process.execPath,
  args: ['dist/index.js'],
  env: { PATH: process.env.PATH, PAYZU_API_KEY: 'fixture-key', PAYZU_API_URL: `http://127.0.0.1:${api.address().port}` },
}));

async function call(name, args, response = {}) {
  Object.assign(reply, { status: 200, type: 'application/json', body: '{"ok":true}' }, response);
  calls.length = 0;
  const result = await client.callTool({ name, arguments: args });
  return { result, sent: calls[0], text: result.content[0].text };
}

try {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name), definitions.map((tool) => tool.name));
  assert.ok(tools.every((tool) => tool.title && tool.annotations && /^[a-z_]{1,64}$/.test(tool.name)));
  assert.match(client.getInstructions(), /centavos/);
  assert.doesNotMatch(JSON.stringify(definitions), /cvv|card_token|payment_token/);

  const get = await call('payments_list', { limit: 5, status: 'paid' });
  assert.equal(get.sent.route, 'GET /v2/payments?limit=5&status=paid');
  assert.equal(get.sent.headers.authorization, 'Bearer fixture-key');
  assert.equal(get.sent.body, '');

  const pay = await call('invoices_pay', { invoice_id: 'in_1', method: 'pix', idempotency_key: 'pedido-1' });
  assert.equal(pay.sent.route, 'POST /v2/invoices/in_1/payments');
  assert.equal(pay.sent.headers['idempotency-key'], 'pedido-1');
  assert.deepEqual(JSON.parse(pay.sent.body), { method: 'pix' });

  const removed = await call('plans_delete', { plan_id: 'plan_1' }, { status: 204 });
  assert.equal(removed.sent.route, 'DELETE /v2/plans/plan_1');
  assert.equal(JSON.parse(removed.text).ok, true);

  const document = { filename: 'nota.pdf', base64: Buffer.from('%PDF').toString('base64') };
  const defense = await call('disputes_defend', { dispute_id: 'dp_1', reason: 'Entregue', document });
  assert.match(defense.sent.headers['content-type'], /^multipart\/form-data; boundary=/);
  assert.match(defense.sent.body, /name="document"; filename="nota\.pdf"[\s\S]*%PDF/);

  const file = await call('disputes_document', { dispute_id: 'dp_1' }, { type: 'application/pdf', body: '%PDF' });
  assert.equal(file.result.content[0].resource.mimeType, 'application/pdf');
  assert.equal(Buffer.from(file.result.content[0].resource.blob, 'base64').toString(), '%PDF');

  const refused = await call('invoices_create', { description: 'x', idempotency_key: 'a' }, {
    status: 400,
    body: JSON.stringify({ message: 'Inválido', code: 'PZ001', details: [{ field: 'amount', message: 'Obrigatório' }] }),
  });
  assert.equal(refused.result.isError, true);
  assert.equal(refused.text, '[400] Inválido (code=PZ001) [{"field":"amount","message":"Obrigatório"}]');

  assert.match((await call('invoices_pay', { invoice_id: 'in_1', method: 'credit_card', cvv: '123', idempotency_key: 'a' })).text, /não aceita: cvv/);
  assert.match((await call('invoices_get', {})).text, /obrigatórios: invoice_id/);
  assert.equal(calls.length, 0);

  const withPath = definitions.filter((tool) => tool.path.includes('{'));
  for (const { name, path, inputSchema } of withPath) {
    const ids = [...path.matchAll(/\{(\w+)\}/g)].map(([, key]) => key);
    const args = Object.fromEntries((inputSchema.required ?? []).map((key) => [key, ids.includes(key) ? '../refunds?x=' : document]));
    const forged = await call(name, args);
    assert.match(forged.text, /^Identificador inválido/, name);
    assert.equal(calls.length, 0, name);
  }
  console.log(`SMOKE OK: ${tools.length} tools do Gateway, ${withPath.length} com id adulterado recusado`);
} finally {
  await client.close();
  api.close();
}
