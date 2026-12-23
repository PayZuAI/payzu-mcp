// Shared smoke of the packages generated from a contract: runs dist/index.js against a fake API.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const OK = { status: 200, type: 'application/json', body: '{"ok":true}' };
const HINTS = {
  read: { readOnlyHint: true },
  add: { readOnlyHint: false, destructiveHint: false },
  change: { readOnlyHint: false, destructiveHint: true },
};

/** Smallest value the schema accepts by type; the fake API does not check formats. */
function sample(schema) {
  const { type, enum: options, anyOf, oneOf = anyOf, properties, required = [], items } = schema;
  if (schema.const !== undefined) return schema.const;
  if (options) return options[0];
  if (oneOf) return sample(oneOf[0]);
  if (properties) return Object.fromEntries(required.map((key) => [key, sample(properties[key])]));
  if (type === 'array') return [sample(items)];
  if (type === 'boolean') return true;
  return ['integer', 'number'].includes(type) ? 1 : 'id_1';
}

const pathKeys = ({ path }) => [...path.matchAll(/\{(\w+)\}/g)].map(([, key]) => key);

/**
 * @param {(apiUrl: string) => Record<string, string>} options.env environment of the server under test
 * @param {string} options.authorization header that every request must carry
 * @param {(req: import('node:http').IncomingMessage) => object | undefined} [options.route] answers what is not the product API
 * @param {(call: Function) => Promise<void>} options.check rules of the product
 */
export async function smokeContract({ env, authorization, route = () => undefined, check }) {
  const definitions = JSON.parse(readFileSync('src/tools.json', 'utf8'));
  const calls = [];
  const reply = { ...OK };

  const api = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const other = route(req);
    if (!other) calls.push({ route: `${req.method} ${req.url}`, headers: req.headers, body: Buffer.concat(chunks).toString() });
    const { status, type, body, headers } = other ?? reply;
    res.writeHead(status, { 'content-type': type, ...headers });
    res.end(status === 204 ? undefined : body);
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');

  const client = new Client({ name: 'smoke', version: '0.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['dist/index.js'],
    env: { PATH: process.env.PATH, ...env(`http://127.0.0.1:${api.address().port}`) },
  }));

  async function call(name, args = {}, response = {}) {
    Object.assign(reply, OK, response);
    calls.length = 0;
    const result = await client.callTool({ name, arguments: args });
    const [content] = result.content;
    return { result, content, text: content.text, sent: calls[0] };
  }

  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(({ name }) => name), definitions.map(({ name }) => name));
    assert.ok(client.getInstructions());

    for (const definition of definitions) {
      const { name, title, description, hint, method, path, inputSchema: { properties, required = [] } } = definition;
      assert.match(name, /^[a-z][a-z_]{1,63}$/);
      assert.ok(title && description, name);
      assert.deepEqual(tools.find((tool) => tool.name === name).annotations, HINTS[hint], name);

      const args = Object.fromEntries(required.map((key) => [key, sample(properties[key])]));
      const { sent, result } = await call(name, args);
      const [sentPath] = sent.route.split('?');
      assert.equal(sentPath, `${method.toUpperCase()} ${path.replace(/\{(\w+)\}/g, (_, key) => args[key])}`, name);
      assert.equal(sent.headers.authorization, authorization, name);
      assert.equal(sent.headers['idempotency-key'], args.idempotency_key, name);
      assert.ok(!result.isError, name);

      if (required.length > 0) {
        assert.match((await call(name)).text, /^Campos obrigatórios/, name);
        assert.equal(calls.length, 0, name);
      }
      const keys = pathKeys(definition);
      if (keys.length > 0) {
        const forged = await call(name, { ...args, ...Object.fromEntries(keys.map((key) => [key, '../outra?x='])) });
        assert.match(forged.text, /^Identificador inválido/, name);
        assert.equal(calls.length, 0, name);
      }
    }
    assert.match((await call(definitions[0].name, { campo_inventado: 1 })).text, /não aceita: campo_inventado/);

    await check(call);
    const forged = definitions.filter((definition) => pathKeys(definition).length > 0).length;
    console.log(`SMOKE OK: ${definitions.length} tools na rota certa, ${forged} com id adulterado recusado`);
  } finally {
    await client.close();
    api.close();
  }
}
