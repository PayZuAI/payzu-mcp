// Shared smoke of a hosted server: runs dist/index.js against a fake API and goes through the whole OAuth flow.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';

const PORT = 18766;
const BASE = `http://127.0.0.1:${PORT}`;
const REDIRECT = 'https://cliente.example/callback';
const VERIFIER = 'fixture-verifier-with-at-least-forty-three-chars';

const upstream = { status: 200, calls: [] };

const form = (path, body) => fetch(BASE + path, { method: 'POST', body: new URLSearchParams(body), redirect: 'manual' });
const json = (path) => fetch(BASE + path).then((res) => res.json());

const rpc = (method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params });

const post = ({ prefix }, authorization, body) => fetch(`${BASE}${prefix}/mcp`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    ...(authorization && { authorization }),
  },
  body: JSON.stringify(body),
});
const mcp = (product, authorization, method, params) => post(product, authorization, rpc(method, params));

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

async function checkMetadata(product) {
  const { prefix } = product;
  const resource = await json(`/.well-known/oauth-protected-resource${prefix}`);
  assert.deepEqual([resource.resource, resource.authorization_servers], [BASE + prefix, [BASE + prefix]]);
  const metadata = await json(`/.well-known/oauth-authorization-server${prefix}`);
  assert.deepEqual([metadata.issuer, metadata.token_endpoint], [BASE + prefix, `${BASE}${prefix}/token`]);
  const [scheme] = product.authorization.split(' ');
  for (const sent of [undefined, scheme, `${scheme} a b`]) {
    const refused = await mcp(product, sent, 'tools/list');
    assert.equal(refused.status, 401, sent);
    assert.equal(refused.headers.get('www-authenticate'), `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource${prefix}"`);
  }
}

async function checkConsentPage({ key, prefix, fields }, products, request) {
  const page = await fetch(`${BASE}${prefix}/authorize?${new URLSearchParams({ ...request, response_type: 'code', code_challenge_method: 'S256' })}`);
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.ok(html.includes(`action="${prefix}/authorize"`) && !html.includes('<b>Smoke</b>'));
  assert.deepEqual(products.filter(({ permission }) => html.includes(permission)).map((product) => product.key), [key], 'permissões de outro produto');
  assert.deepEqual([...html.matchAll(/<input type="password" id="(\w+)"/g)].map(([, name]) => name), Object.keys(fields));
}

async function connect(product, products) {
  const { key, prefix, account, fields, authorization } = product;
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
  await checkConsentPage(product, products, request);

  const authorize = (body) => form(`${prefix}/authorize`, body);
  const token = (body) => form(`${prefix}/token`, body);
  const consent = { ...request, ...fields };
  const repeated = [...Object.entries(consent), ['client_id', client.client_id], ['code', 'a'], ['code', 'b'], ['grant_type', 'authorization_code']];
  for (const send of [authorize, token]) assert.equal((await send(repeated)).status, 400, 'campo repetido');
  for (const name of Object.keys(fields)) assert.equal((await authorize({ ...consent, [name]: ' ' })).status, 400, `sem ${name}`);
  for (const [status, message] of [[401, 'Credencial inválida'], [403, 'lista de IPs'], [503, 'Não foi possível validar']]) {
    upstream.status = status;
    const refused = await authorize(consent);
    assert.equal(refused.status, 401);
    assert.ok((await refused.text()).includes(message), `${key}: ${status}`);
  }
  upstream.status = 200;
  const redirect = new URL((await authorize(consent)).headers.get('location'));
  assert.deepEqual(upstream.calls.at(-1), { url: `/${key}-api${account}`, authorization });
  assert.equal(redirect.searchParams.get('state'), 'fixture-state');

  const exchange = { grant_type: 'authorization_code', code: redirect.searchParams.get('code'), client_id: client.client_id, redirect_uri: REDIRECT };
  assert.equal((await token({ ...exchange, code_verifier: 'outro' })).status, 400, 'PKCE errado não pode trocar o código');
  const tokens = await token({ ...exchange, code_verifier: VERIFIER }).then((res) => res.json());

  const refresh = { grant_type: 'refresh_token', refresh_token: tokens.refresh_token };
  for (const [status, expected, reason] of [[200, 200, 'renovação'], [503, 200, 'API fora do ar'], [401, 400, 'credencial trocada']]) {
    upstream.status = status;
    assert.equal((await token(refresh)).status, expected, `${key}: ${reason}`);
  }
  upstream.status = 200;
  return { sealed: `Bearer ${tokens.access_token}`, refresh };
}

async function checkTools(product, sealed) {
  const { key, authorization, probe, count, localOnly } = product;
  const { tools } = await result(await mcp(product, sealed, 'tools/list'));
  assert.equal(tools.length, count, key);
  assert.deepEqual(tools.filter(({ name }) => localOnly.includes(name)), []);
  for (const sent of [sealed, authorization]) {
    upstream.calls.length = 0;
    await mcp(product, sent, 'tools/call', { name: probe, arguments: {} }).then(result);
    assert.equal(upstream.calls[0].authorization, authorization, key);
  }
  upstream.calls.length = 0;
  const batch = Array(2).fill(rpc('tools/call', { name: probe, arguments: {} }));
  assert.equal((await post(product, sealed, batch)).status, 400, `${key}: vários pedidos numa chamada só`);
  for (const name of localOnly) {
    assert.equal((await result(await mcp(product, sealed, 'tools/call', { name, arguments: {} }))).isError, true, name);
  }
  assert.equal(upstream.calls.length, 0, `${key}: vários pedidos numa chamada só e função só local não podem chamar a API`);
}

/**
 * @param {(api: (key: string) => string) => Record<string, string>} options.env address of the fake API of each product
 * @param {object[]} options.products what each product must accept, show and refuse
 */
export async function smokeHosted({ env, products }) {
  const api = createServer((req, res) => {
    upstream.calls.push({ url: req.url, authorization: req.headers.authorization });
    res.writeHead(upstream.status, { 'content-type': 'application/json' });
    res.end('{}');
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');

  const server = spawn(process.execPath, ['dist/index.js'], {
    env: {
      ...process.env,
      ...env((key) => `http://127.0.0.1:${api.address().port}/${key}-api`),
      PORT: String(PORT),
      MCP_TOKEN_KEY: '00'.repeat(32),
      MCP_PUBLIC_URL: BASE,
      no_proxy: '127.0.0.1',
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });

  try {
    await waitForHealth();
    const sessions = new Map();
    for (const product of products) {
      await checkMetadata(product);
      const session = await connect(product, products);
      await checkTools(product, session.sealed);
      sessions.set(product, session);
    }
    for (const [own, { sealed, refresh }] of sessions) {
      for (const other of products.filter((product) => product !== own)) {
        assert.equal((await mcp(other, sealed, 'tools/list')).status, 401, `conexão de ${own.key} não vale em ${other.key}`);
        assert.equal((await form(`${other.prefix}/token`, refresh)).status, 400, `renovação de ${own.key} não vale em ${other.key}`);
      }
    }
    for (const image of ['icon.png', 'brand/logo.png', 'brand/logo-dark.png', 'brand/bg.jpg', 'brand/bg-dark.jpg']) {
      const { status, headers } = await fetch(`${BASE}/${image}`);
      assert.deepEqual([status, headers.get('content-type')], [200, image.endsWith('jpg') ? 'image/jpeg' : 'image/png'], image);
    }
    console.log(`SMOKE OK: hospedado com ${products.map(({ key, count }) => `${key} (${count})`).join(', ')}`);
  } finally {
    server.kill('SIGTERM');
    api.close();
  }
}
