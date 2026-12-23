import type { AxiosInstance } from 'axios';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { ADDITIVE, DESTRUCTIVE, READ_ONLY, fail, ok } from './results.js';

/** One entry of the `tools.json` that scripts/sync-contract.mjs writes from the published OpenAPI. */
export interface ContractTool {
  name: string;
  title: string;
  description: string;
  hint: 'read' | 'add' | 'change';
  /** Takes money out of the account: registered only in the local server. */
  cashOut?: boolean;
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  query: string[];
  idempotent?: boolean;
  /** Multipart field that receives the `{ filename, base64 }` file. */
  file?: string;
  binary?: boolean;
  inputSchema: { type: 'object'; properties: Record<string, object>; required?: string[] };
}

export interface ContractServer {
  name: string;
  title: string;
  version: string;
  instructions: string;
  tools: readonly ContractTool[];
}

type Args = Record<string, unknown>;

const HINTS = { read: READ_ONLY, add: ADDITIVE, change: DESTRUCTIVE };

const pick = (args: Args, keep: (key: string) => boolean): Args =>
  Object.fromEntries(Object.entries(args).filter(([key, value]) => keep(key) && value !== undefined));

function requestBody(tool: ContractTool, fields: Args): Args | FormData | undefined {
  if (!tool.file) return Object.keys(fields).length > 0 || tool.method !== 'get' ? fields : undefined;
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (key !== tool.file) form.append(key, String(value));
  }
  const { filename, base64 } = fields[tool.file] as { filename: string; base64: string };
  form.append(tool.file, new Blob([Buffer.from(base64, 'base64')]), filename);
  return form;
}

async function callTool(http: AxiosInstance, tool: ContractTool, args: Args) {
  const { properties, required = [] } = tool.inputSchema;
  const unknown = Object.keys(args).filter((key) => !Object.hasOwn(properties, key));
  if (unknown.length > 0) throw new Error(`Campos que ${tool.name} não aceita: ${unknown.join(', ')}.`);
  const missing = required.filter((key) => args[key] === undefined);
  if (missing.length > 0) throw new Error(`Campos obrigatórios: ${missing.join(', ')}.`);

  const inPath = new Set([...tool.path.matchAll(/\{(\w+)\}/g)].map(([, key]) => key));
  const isBody = (key: string) => !inPath.has(key) && !tool.query.includes(key) && key !== 'idempotency_key';
  const { data, headers } = await http.request({
    method: tool.method,
    url: tool.path.replace(/\{(\w+)\}/g, (_, key: string) => String(args[key])),
    params: pick(args, (key) => tool.query.includes(key)),
    data: requestBody(tool, pick(args, isBody)),
    headers: {
      ...(tool.file && { 'Content-Type': undefined }),
      ...(args.idempotency_key !== undefined && { 'Idempotency-Key': String(args.idempotency_key) }),
    },
    ...(tool.binary && { responseType: 'arraybuffer' as const }),
  });
  if (!tool.binary) return ok(data === '' || data === undefined ? { ok: true } : data);
  const mimeType = String(headers['content-type'] ?? 'application/octet-stream');
  const blob = Buffer.from(data as ArrayBuffer).toString('base64');
  return { content: [{ type: 'resource' as const, resource: { uri: `payzu:/${tool.path}`, mimeType, blob } }] };
}

export function createContractServer(
  http: AxiosInstance,
  { tools, instructions, ...info }: ContractServer,
  { enableCashOut = false }: { enableCashOut?: boolean } = {},
): Server {
  const enabled = new Map(tools.filter((tool) => enableCashOut || !tool.cashOut).map((tool) => [tool.name, tool]));
  const server = new Server(info, { capabilities: { tools: {} }, instructions });

  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: [...enabled.values()].map(({ name, title, description, hint, inputSchema }) => ({
      name, title, description, annotations: HINTS[hint], inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const tool = enabled.get(params.name);
    if (!tool) return fail(new Error(`Ferramenta desconhecida: ${params.name}.`));
    try {
      return await callTool(http, tool, params.arguments ?? {});
    } catch (error) {
      return fail(error);
    }
  });

  return server;
}
