#!/usr/bin/env node
// Writes packages/<product>/src/tools.json from the published OpenAPI and packages/<product>/operations.json.
// Usage: node scripts/sync-contract.mjs <product> [path or URL of the contract]
import { readFileSync, writeFileSync } from 'node:fs';

const [product, source] = process.argv.slice(2);
const dir = new URL(`../packages/${product}/`, import.meta.url);
const table = JSON.parse(readFileSync(new URL('operations.json', dir), 'utf8'));
const from = source ?? table.contract;
const contract = from.startsWith('http')
  ? await fetch(from).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status} em ${from}`))))
  : JSON.parse(readFileSync(from, 'utf8'));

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
  return Object.fromEntries(Object.entries(node)
    .filter(([key, value]) => !DROPPED.has(key) && Math.abs(value) !== UNBOUNDED)
    .map(([key, value]) => [key, resolve(value, seen)]));
}

const kebab = (id) => id.replace(/_/g, '-').replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase();

function buildTool({ method, path, operation, shared }, { omit = [], ...tool }) {
  const parameters = resolve([...(shared ?? []), ...(operation.parameters ?? [])]);
  const [type, media] = Object.entries(resolve(operation.requestBody ?? {}).content ?? {})[0] ?? [];
  const body = media?.schema ?? {};
  const inputs = parameters.filter((parameter) => parameter.in !== 'header');
  const idempotency = parameters.find((parameter) => parameter.name === 'Idempotency-Key');
  const file = type === 'multipart/form-data'
    ? Object.keys(body.properties).find((key) => body.properties[key].format === 'binary') : undefined;

  const absent = omit.filter((key) => !body.properties?.[key]);
  if (absent.length > 0) throw new Error(`${operation.operationId}: omit cita campo que o contrato não tem: ${absent.join(', ')}`);
  const properties = {
    ...Object.fromEntries(inputs.map(({ name, schema, description }) => [name, { ...schema, ...(description && { description }) }])),
    ...Object.fromEntries(Object.entries(body.properties ?? {}).filter(([key]) => !omit.includes(key))),
    ...(file && { [file]: { ...FILE, description: body.properties[file].description } }),
    ...(idempotency && {
      idempotency_key: { ...idempotency.schema, description: 'Chave única do pedido. Repetir a chamada com a mesma chave não duplica a operação.' },
    }),
  };
  const required = [
    ...inputs.filter((parameter) => parameter.required).map((parameter) => parameter.name),
    ...(body.required ?? []).filter((key) => !omit.includes(key)),
    ...(idempotency?.required ? ['idempotency_key'] : []),
  ];
  const success = Object.entries(operation.responses).find(([status]) => status.startsWith('2'))?.[1];
  const types = Object.keys(resolve(success ?? {}).content ?? {});
  const text = [operation.summary, operation.description].filter(Boolean).map((part) => part.trim().replace(/([^.!?])$/, '$1.'));

  return {
    name: tool.name,
    title: operation.summary,
    description: [...text, `Doc: ${table.docs}/${table.docSlugs?.[operation.operationId] ?? kebab(operation.operationId)}`].join(' '),
    hint: tool.hint,
    ...(tool.cashOut && { cashOut: true }),
    method,
    path,
    query: inputs.filter((parameter) => parameter.in === 'query').map((parameter) => parameter.name),
    ...(file && { file }),
    ...(types.length > 0 && !types.includes('application/json') && { binary: true }),
    inputSchema: { type: 'object', properties, ...(required.length > 0 && { required }) },
  };
}

const operations = new Map(Object.entries(contract.paths).flatMap(([path, item]) => METHODS
  .filter((method) => item[method])
  .map((method) => [item[method].operationId, { method, path, operation: item[method], shared: item.parameters }])));

const decided = [...Object.keys(table.tools), ...Object.values(table.excluded).flat()];
const problems = [
  ...[...operations.keys()].filter((id) => !decided.includes(id)).map((id) => `sem decisão em operations.json: ${id}`),
  ...decided.filter((id) => !operations.has(id)).map((id) => `fora do contrato: ${id}`),
  ...decided.filter((id, index) => decided.indexOf(id) !== index).map((id) => `repetida: ${id}`),
];
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const tools = Object.entries(table.tools).map(([id, tool]) => buildTool(operations.get(id), tool));
writeFileSync(new URL('src/tools.json', dir), `${JSON.stringify(tools, null, 1)}\n`);
console.log(`${product}: ${tools.length} ferramentas, ${operations.size - tools.length} operações de fora`);
