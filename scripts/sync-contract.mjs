#!/usr/bin/env node
// Writes src/tools.json and the README tool list of the current package from its published OpenAPI and operations.json.
// Usage, inside the package: node ../../scripts/sync-contract.mjs [path or URL of the contract]
import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { name: product } = readJson('package.json');
const table = readJson('operations.json');
const from = process.argv[2] ?? table.contract;
const text = from.startsWith('http')
  ? await fetch(from).then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status} em ${from}`))))
  : readFileSync(from, 'utf8');
const contract = text.startsWith('{') ? JSON.parse(text) : parse(text);

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const DROPPED = new Set(['example', 'examples', '$schema', 'x-codeSamples']);
const UNBOUNDED = Number.MAX_SAFE_INTEGER;
const FILE = {
  type: 'object',
  properties: { filename: { type: 'string' }, base64: { type: 'string', description: 'Conteúdo em base64.' } },
  required: ['filename', 'base64'],
};

function resolve(node, seen = []) {
  if (Array.isArray(node)) return node.map((item) => resolve(item, seen));
  if (!node || typeof node !== 'object') return node;
  if (node.$ref) {
    if (seen.includes(node.$ref)) return {};
    const target = node.$ref.split('/').slice(1).reduce((value, key) => value[key], contract);
    return resolve(target, [...seen, node.$ref]);
  }
  // `format` already says it: the generated date pattern alone has 300 characters.
  const redundant = (key) => key === 'pattern' && typeof node.format === 'string' && typeof node.pattern === 'string';
  return Object.fromEntries(Object.entries(node)
    .filter(([key, value]) => !DROPPED.has(key) && !redundant(key) && Math.abs(value) !== UNBOUNDED)
    .map(([key, value]) => [key, resolve(value, seen)]));
}

const kebab = (id) => id.replace(/_/g, '-').replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase();
const sentence = (value) => value.trim().replace(/\s+/g, ' ').replace(/([^.!?:])$/, '$1.');

function buildTool({ method, path, operation, shared }, { title = operation.summary, omit = [], require = [], ...tool }) {
  const id = operation.operationId;
  if (!title) throw new Error(`${id}: o contrato não tem summary, então a tabela precisa de title`);
  const parameters = resolve([...(shared ?? []), ...(operation.parameters ?? [])]);
  const [type, media] = Object.entries(resolve(operation.requestBody ?? {}).content ?? {})[0] ?? [];
  const body = media?.schema ?? {};
  const inputs = parameters.filter((parameter) => parameter.in !== 'header');
  const query = inputs.filter((parameter) => parameter.in === 'query');
  const joined = query.filter(({ schema, explode }) => schema.type === 'array' && explode === false).map(({ name }) => name);
  const idempotency = parameters.find((parameter) => parameter.name === 'Idempotency-Key');
  const file = type === 'multipart/form-data'
    ? Object.keys(body.properties).find((key) => body.properties[key].format === 'binary') : undefined;

  const properties = {
    ...Object.fromEntries(inputs.map(({ name, schema, description }) => [name, { ...schema, ...(description && { description }) }])),
    ...Object.fromEntries(Object.entries(body.properties ?? {}).filter(([key]) => !omit.includes(key))),
    ...(file && { [file]: { ...FILE, description: body.properties[file].description } }),
    ...(idempotency && {
      idempotency_key: { ...idempotency.schema, description: 'Chave única do pedido. Repetir a chamada com a mesma chave não duplica a operação.' },
    }),
  };
  const absent = [...omit.filter((key) => !body.properties?.[key]), ...require.filter((key) => !properties[key])];
  if (absent.length > 0) throw new Error(`${id}: a tabela cita campo que o contrato não tem: ${absent.join(', ')}`);
  const required = new Set([
    ...inputs.filter((parameter) => parameter.required).map((parameter) => parameter.name),
    ...(body.required ?? []).filter((key) => !omit.includes(key)),
    ...(idempotency?.required ? ['idempotency_key'] : []),
    ...require,
  ]);
  const about = [title, operation.description].filter(Boolean).map(sentence);

  return {
    name: tool.name,
    title,
    description: [...about, `Doc: ${table.docs}/${table.docSlugs?.[id] ?? kebab(id)}`].join(' '),
    hint: tool.hint,
    ...(tool.localOnly && { localOnly: true }),
    method,
    path,
    query: query.map((parameter) => parameter.name),
    ...(joined.length > 0 && { joined }),
    ...(file && { file }),
    inputSchema: { type: 'object', properties, ...(required.size > 0 && { required: [...required] }) },
  };
}

const operations = new Map(Object.entries(contract.paths).flatMap(([path, item]) => METHODS
  .filter((method) => item[method])
  .map((method) => [item[method].operationId, { method, path, operation: item[method], shared: item.parameters }])));

const decided = [...Object.keys(table.tools), ...Object.values(table.excluded).flat()];
const names = Object.values(table.tools).map((tool) => tool.name);
const repeated = (list) => list.filter((item, index) => list.indexOf(item) !== index);
const problems = [
  ...[...operations.keys()].filter((id) => !decided.includes(id)).map((id) => `sem decisão em operations.json: ${id}`),
  ...decided.filter((id) => !operations.has(id)).map((id) => `fora do contrato: ${id}`),
  ...repeated([...decided, ...names]).map((id) => `repetida: ${id}`),
];
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const tools = Object.entries(table.tools).map(([id, tool]) => buildTool(operations.get(id), tool));
writeFileSync('src/tools.json', `${JSON.stringify(tools, null, 1)}\n`);

const LIST = /(<!-- tools -->\n)[\s\S]*(<!-- \/tools -->)/;
const readme = readFileSync('README.md', 'utf8');
if (!LIST.test(readme)) throw new Error('README.md sem as marcas <!-- tools --> e <!-- /tools -->');
const rows = tools.map((tool) => `| \`${tool.name}\`${tool.localOnly ? ' ¹' : ''} | ${tool.method.toUpperCase()} ${tool.path} |`);
writeFileSync('README.md', readme.replace(LIST, (_, open, close) => [open.trim(), '| Tool | Operation |', '|---|---|', ...rows, close].join('\n')));

const localOnly = tools.filter((tool) => tool.localOnly).length;
console.log(`${product}: ${tools.length} ferramentas (${localOnly} só na instalação local), ${operations.size - tools.length} operações de fora`);
