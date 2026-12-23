#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';

const PORT = 18766;
const BASE = `http://127.0.0.1:${PORT}`;
const REDIRECT = 'https://cliente.example/callback';
const VERIFIER = 'fixture-verifier-with-at-least-forty-three-chars';
const CASH_OUT = {
  pix: ['withdraw_create', 'withdraw_by_qr', 'internal_transfer_create', 'refund_create'],
  gateway: ['invoices_refund', 'disputes_accept'],
};
const PRODUCTS = [
  { key: 'pix', prefix: '', account: '/pix-api/user', probe: 'account_balance', count: 46, permission: 'Criar e consultar cobranças Pix' },
  { key: 'gateway', prefix: '/gateway', account: '/gateway-api/v2/account', probe: 'account_get', count: 61, permission: 'Criar e consultar faturas, links, planos e assinaturas' },
];

const upstream = { status: 200, calls: [] };
const api = createServer((req, res) => {
  upstream.calls.push(`${req.url} ${req.headers.authorization}`);
  res.writeHead(upstream.status, { 'content-type': 'application/json' });
  res.end('{}');
});
api.listen(0, '127.0.0.1');
await once(api, 'listening');
const apiUrl = `http://127.0.0.1:${api.address().port}`;

const server = spawn(process.execPath, ['dist/index.js'], {
  env: {
    ...process.env,
    PORT: String(PORT),
    MCP_TOKEN_KEY: '00'.repeat(32),
    MCP_PUBLIC_URL: BASE,
    PAYZU_PIX_API_URL: `${apiUrl}/pix-api`,
    PAYZU_GATEWAY_API_URL: `${apiUrl}/gateway-api`,
    no_proxy: '127.0.0.1',
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});

const form = (path, body) => fetch(BASE + path, { method: 'POST', body: new URLSearchParams(body), redirect: 'manual' });
const json = (path) => fetch(BASE + path).then((res) => res.json());

const mcp = (prefix, bearer, method, params = {}) => fetch(`${BASE}${prefix}/mcp`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    ...(bearer && { authorization: `Bearer ${bearer}` }),
  },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
});

async function result(response) {
  const line = (await response.text()).split('\n').find((text) => text.startsWith('data: '));
  return JSON.parse(line.slice('data: '.length)).result;
}

async function waitForHealth(attemptsLeft = 50) {
  if (await fetch(`${BASE}/healthz`).then((res) => res.ok, () => false)) return;
  assert.ok(attemptsLeft > 0, 'servidor hospedado não respondeu');
  await new Promise((resolve) => setTimeout(resolve, 100));
  await waitForHealth(attemptsLeft - 1);
}

async function connect({ key, prefix, account }) {
  const resource = await json(`/.well-known/oauth-protected-resource${prefix}`);
  assert.deepEqual([resource.resource, resource.authorization_servers], [BASE + prefix, [BASE + prefix]]);
  const metadata = await json(`/.well-known/oauth-authorization-server${prefix}`);
  assert.deepEqual([metadata.issuer, metadata.token_endpoint], [BASE + prefix, `${BASE}${prefix}/token`]);
  const anonymous = await mcp(prefix, undefined, 'tools/list');
  assert.equal(anonymous.status, 401);
  assert.ok(anonymous.headers.get('www-authenticate').endsWith(`/.well-known/oauth-protected-resource${prefix}"`));

  const client = await fetch(`${BASE}${prefix}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ redirect_uris: [REDIRECT], client_name: '<b>Smoke</b>' }),
  }).then((res) => res.json());
  const request = {
    client_id: client.client_id,
    redirect_uri: REDIRECT,
    state: 'fixture-state',
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
  };
  const page = await fetch(`${BASE}${prefix}/authorize?${new URLSearchParams({ ...request, response_type: 'code', code_challenge_method: 'S256' })}`);
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.ok(html.includes(`action="${prefix}/authorize"`) && !html.includes('<b>Smoke</b>'));
  assert.deepEqual(PRODUCTS.filter(({ permission }) => html.includes(permission)).map((product) => product.key), [key], 'permissões de outro produto');

  const consent = { ...request, token: `fixture-${key}` };
  const repeated = [['client_id', client.client_id], ['client_id', client.client_id], ['code', 'a'], ['code', 'b'], ['grant_type', 'authorization_code']];
  for (const path of ['authorize', 'token']) {
    assert.equal((await form(`${prefix}/${path}`, repeated)).status, 400, `campo repetido em ${path}`);
  }
  upstream.status = 401;
  assert.equal((await form(`${prefix}/authorize`, consent)).status, 401, 'credencial recusada não pode autorizar');
  upstream.status = 200;
  const redirect = new URL((await form(`${prefix}/authorize`, consent)).headers.get('location'));
  assert.equal(upstream.calls.at(-1), `${account} Bearer fixture-${key}`);
  assert.equal(redirect.searchParams.get('state'), 'fixture-state');

  const exchange = { grant_type: 'authorization_code', code: redirect.searchParams.get('code'), client_id: client.client_id, redirect_uri: REDIRECT };
  assert.equal((await form(`${prefix}/token`, { ...exchange, code_verifier: 'outro' })).status, 400, 'PKCE errado não pode trocar o código');
  const tokens = await form(`${prefix}/token`, { ...exchange, code_verifier: VERIFIER }).then((res) => res.json());
  return { ...tokens, client_id: client.client_id };
}

try {
  await waitForHealth();
  const sessions = {};
  for (const product of PRODUCTS) {
    const { key, prefix, probe, count } = product;
    const session = await connect(product);
    sessions[key] = session;

    const { tools } = await result(await mcp(prefix, session.access_token, 'tools/list'));
    assert.equal(tools.length, count, key);
    assert.deepEqual(tools.filter(({ name }) => CASH_OUT[key].includes(name)), []);
    await mcp(prefix, session.access_token, 'tools/call', { name: probe, arguments: {} }).then(result);
    assert.ok(upstream.calls.at(-1).endsWith(`Bearer fixture-${key}`));
    for (const name of CASH_OUT[key]) {
      const sent = upstream.calls.length;
      assert.equal((await result(await mcp(prefix, session.access_token, 'tools/call', { name, arguments: {} }))).isError, true, name);
      assert.equal(upstream.calls.length, sent, name);
    }

    const refresh = { grant_type: 'refresh_token', refresh_token: session.refresh_token, client_id: session.client_id };
    for (const [status, expected, reason] of [[200, 200, 'renovação'], [503, 200, 'API fora do ar'], [401, 400, 'credencial trocada']]) {
      upstream.status = status;
      assert.equal((await form(`${prefix}/token`, refresh)).status, expected, reason);
    }
    upstream.status = 200;
  }

  for (const [own, other] of [[PRODUCTS[0], PRODUCTS[1]], [PRODUCTS[1], PRODUCTS[0]]]) {
    const { access_token, refresh_token } = sessions[own.key];
    assert.equal((await mcp(other.prefix, access_token, 'tools/list')).status, 401, 'conexão de um produto não vale no outro');
    assert.equal((await form(`${other.prefix}/token`, { grant_type: 'refresh_token', refresh_token })).status, 400);
  }
  console.log(`SMOKE OK: hospedado com ${PRODUCTS.map(({ key, count }) => `${key} (${count})`).join(' e ')}, sem saída de dinheiro`);
} finally {
  server.kill('SIGTERM');
  api.close();
}
