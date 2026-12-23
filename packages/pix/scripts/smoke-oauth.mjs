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

const upstream = { status: 200 };
const api = createServer((_req, res) => {
  res.writeHead(upstream.status, { 'content-type': 'application/json' });
  res.end('{}');
});
api.listen(0, '127.0.0.1');
await once(api, 'listening');

const server = spawn(process.execPath, ['dist/remote.js'], {
  env: {
    ...process.env,
    PORT: String(PORT),
    MCP_TOKEN_KEY: '00'.repeat(32),
    MCP_PUBLIC_URL: BASE,
    PAYZU_API_URL: `http://127.0.0.1:${api.address().port}`,
    no_proxy: '127.0.0.1',
  },
  stdio: 'ignore',
});

const form = (path, body) => fetch(BASE + path, { method: 'POST', body: new URLSearchParams(body), redirect: 'manual' });

async function waitForHealth(attemptsLeft = 50) {
  if (await fetch(`${BASE}/healthz`).then((res) => res.ok, () => false)) return;
  assert.ok(attemptsLeft > 0, 'servidor hospedado não respondeu');
  await new Promise((resolve) => setTimeout(resolve, 100));
  await waitForHealth(attemptsLeft - 1);
}

try {
  await waitForHealth();
  const client = await fetch(`${BASE}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ redirect_uris: [REDIRECT], client_name: 'Smoke' }),
  }).then((res) => res.json());
  const consent = {
    client_id: client.client_id,
    redirect_uri: REDIRECT,
    state: 'fixture-state',
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
    token: 'fixture-token',
  };

  upstream.status = 401;
  assert.equal((await form('/authorize', consent)).status, 401, 'token recusado não pode autorizar');

  upstream.status = 200;
  const redirect = new URL((await form('/authorize', consent)).headers.get('location'));
  assert.equal(redirect.searchParams.get('state'), 'fixture-state');
  const exchange = { grant_type: 'authorization_code', code: redirect.searchParams.get('code'), client_id: client.client_id, redirect_uri: REDIRECT };
  assert.equal((await form('/token', { ...exchange, code_verifier: 'outro' })).status, 400, 'PKCE errado não pode trocar o código');
  const tokens = await form('/token', { ...exchange, code_verifier: VERIFIER }).then((res) => res.json());

  const refresh = { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: client.client_id };
  assert.equal((await form('/token', refresh)).status, 200);
  upstream.status = 503;
  assert.equal((await form('/token', refresh)).status, 200, 'API fora do ar não pode derrubar a conexão');
  upstream.status = 401;
  const refused = await form('/token', refresh);
  assert.equal(refused.status, 400);
  assert.equal((await refused.json()).error, 'invalid_grant', 'token trocado tem de pedir conexão nova');
  console.log('SMOKE OAUTH OK: autorização, PKCE, renovação e token trocado');
} finally {
  server.kill('SIGTERM');
  api.close();
}
