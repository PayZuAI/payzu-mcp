import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { AxiosInstance, AxiosResponse } from 'axios';
import { createHttp, type Connection } from './http.js';
import { ADDITIVE, DESTRUCTIVE, READ_ONLY, fail, ok, okFile, okImage } from './results.js';

/** One entry of the `tools.json` that scripts/sync-contract.mjs writes from the published OpenAPI. */
export interface ContractTool {
  name: string;
  title: string;
  description: string;
  hint: 'read' | 'add' | 'change';
  /** Too sensitive for a shared server: registered only in the local one. */
  localOnly?: boolean;
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  query: string[];
  /** Query lists sent as one comma separated value. */
  joined?: string[];
  /** Multipart field that receives the `{ filename, base64 }` file. */
  file?: string;
  inputSchema: { type: 'object'; properties: Record<string, object>; required?: string[] };
}

export interface ContractProduct {
  name: string;
  title: string;
  version: string;
  instructions: string[];
  tools: readonly object[];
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

function toResult({ data, headers }: AxiosResponse<ArrayBuffer>, uri: string) {
  const bytes = Buffer.from(data);
  if (bytes.length === 0) return ok({ ok: true });
  const [type] = String(headers['content-type'] ?? '').split(';');
  if (type.startsWith('image/')) return okImage(bytes.toString('base64'), type);
  if (type.endsWith('xml') || type.startsWith('text/')) return ok(bytes.toString());
  if (!type.endsWith('json')) return okFile(uri, type, bytes.toString('base64'));
  const body = JSON.parse(bytes.toString());
  return typeof body?.fileBase64 === 'string' ? okFile(uri, body.contentType, body.fileBase64) : ok(body);
}

async function callTool(http: AxiosInstance, server: string, tool: ContractTool, args: Args) {
  const { properties, required = [] } = tool.inputSchema;
  const unknown = Object.keys(args).filter((key) => !Object.hasOwn(properties, key));
  if (unknown.length > 0) throw new Error(`Campos que ${tool.name} não aceita: ${unknown.join(', ')}.`);
  const missing = required.filter((key) => args[key] === undefined);
  if (missing.length > 0) throw new Error(`Campos obrigatórios: ${missing.join(', ')}.`);

  const inPath = new Set([...tool.path.matchAll(/\{(\w+)\}/g)].map(([, key]) => key));
  const isBody = (key: string) => !inPath.has(key) && !tool.query.includes(key) && key !== 'idempotency_key';
  const url = tool.path.replace(/\{(\w+)\}/g, (_, key: string) => String(args[key]));
  const params = Object.entries(pick(args, (key) => tool.query.includes(key)))
    .map(([key, value]) => [key, tool.joined?.includes(key) && Array.isArray(value) ? value.join(',') : value]);
  const response = await http.request<ArrayBuffer>({
    method: tool.method,
    url,
    params: Object.fromEntries(params),
    data: requestBody(tool, pick(args, isBody)),
    responseType: 'arraybuffer',
    headers: {
      ...(tool.file && { 'Content-Type': undefined }),
      ...(args.idempotency_key !== undefined && { 'Idempotency-Key': String(args.idempotency_key) }),
    },
  });
  return toResult(response, `${server}:/${url}`);
}

/** Every operation of a published contract as a tool. `local` adds the ones a shared server must not offer. */
export function contractServer({ tools, instructions, ...info }: ContractProduct) {
  const definitions = tools as readonly ContractTool[];
  const readRoutes = definitions.map((tool) => tool.path);

  return (connection: Connection, { local = false }: { local?: boolean } = {}): Server => {
    const http = createHttp({ name: info.name, version: info.version, readRoutes, ...connection });
    const enabled = new Map(definitions.filter((tool) => local || !tool.localOnly).map((tool) => [tool.name, tool]));
    const server = new Server(info, { capabilities: { tools: {} }, instructions: instructions.join(' ') });

    server.setRequestHandler(ListToolsRequestSchema, () => ({
      tools: [...enabled.values()].map(({ name, title, description, hint, inputSchema }) => ({
        name, title, description, annotations: HINTS[hint], inputSchema,
      })),
    }));

    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const tool = enabled.get(params.name);
      if (!tool) return fail(new Error(`Ferramenta desconhecida: ${params.name}.`));
      try {
        return await callTool(http, info.name, tool, params.arguments ?? {});
      } catch (error) {
        return fail(error);
      }
    });

    return server;
  };
}
