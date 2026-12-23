import { randomUUID } from 'node:crypto';
import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

/** Every field the products use to describe a refusal; each API sends its own subset. */
interface ApiError {
  message?: string;
  detail?: string;
  title?: string;
  errorCode?: string;
  code?: string;
  requestId?: string;
  currentVersion?: number;
  details?: unknown;
  errors?: unknown;
}

export interface Connection {
  /** The whole Authorization header, or the function that renews it. */
  authorization: string | (() => Promise<string>);
  baseUrl: string;
}

export interface HttpConfig extends Connection {
  name: string;
  version: string;
  /** Only these templates may reach stderr, so data in a URL never does. */
  readRoutes: readonly string[];
}

export const basicToken = (id: string, secret: string) => Buffer.from(`${id}:${secret}`).toString('base64');

const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const RETRY_METHODS = new Set(['get', 'head', 'options']);
const MAX_RETRIES = 3;
const API_PATH = /^(?:\/[\w-]+)+$/;

interface RetryConfig extends InternalAxiosRequestConfig {
  __startedAt: number;
  __retrying?: boolean;
}

function backoffMs(attempt: number): number {
  const base = 250 * Math.pow(2, attempt);
  const jitter = Math.random() * 250;
  return Math.min(base + jitter, 5000);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function createHttp({ name, version, authorization, baseUrl, readRoutes }: HttpConfig): AxiosInstance {
  const routes = readRoutes.map((route) => ({
    route, pattern: new RegExp(`^${route.replace(/:\w+|\{\w+\}/g, '[^/]+')}$`),
  }));
  const http = axios.create({
    baseURL: baseUrl,
    timeout: 30_000,
    headers: { 'Content-Type': 'application/json', 'User-Agent': `${name}/${version}` },
    // A list repeats its key, as OpenAPI defaults to; axios would send "status[]=".
    paramsSerializer: { indexes: null },
  });

  http.interceptors.request.use(async (cfg) => {
    // An id with "../" or "?" would reach a different route from the one the user approved.
    if (!API_PATH.test(cfg.url ?? '')) {
      throw new Error('Identificador inválido: use só letras, números, hífen e sublinhado.');
    }
    cfg.headers.set('Authorization', typeof authorization === 'string' ? authorization : await authorization());
    return Object.assign(cfg, { __startedAt: performance.now() });
  });
  http.interceptors.response.use(undefined, async (err: AxiosError) => {
    const cfg = err.config as RetryConfig | undefined;
    if (!cfg || cfg.__retrying) throw err;
    const method = (cfg.method ?? 'get').toLowerCase();
    let status = err.response?.status;
    if (!RETRY_METHODS.has(method) || !RETRY_STATUSES.has(status ?? 0)) throw err;

    // The original interceptor owns the entire sequence, including failures without an Axios config.
    cfg.__retrying = true;
    const correlationId = randomUUID();
    const route = routes.find(({ pattern }) => pattern.test(cfg.url ?? ''))?.route ?? 'unknown';
    let attempt = 1;
    let startedAt = cfg.__startedAt;

    function log(outcome: 'retry_scheduled' | 'success' | 'failed', retryInMs?: number) {
      process.stderr.write(JSON.stringify({
        event: `${name}.http.retry`, correlationId, method, route, attempt, outcome,
        severity: outcome === 'retry_scheduled' ? 'WARNING' : outcome === 'success' ? 'INFO' : 'ERROR',
        durationMs: Math.round(performance.now() - startedAt), retryInMs, statusCode: status,
        errorCode: outcome === 'success' ? undefined : status ? `HTTP_${status}` : 'REQUEST_FAILED',
      }) + '\n');
    }

    for (;;) {
      const delay = Math.floor(backoffMs(attempt - 1));
      const waiting = sleep(delay);
      log('retry_scheduled', delay);
      await waiting;
      attempt++;
      startedAt = performance.now();
      try {
        const response = await http.request(cfg);
        status = response.status;
        log('success');
        return response;
      } catch (error) {
        status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (attempt > MAX_RETRIES || !RETRY_STATUSES.has(status ?? 0)) {
          log('failed');
          throw error;
        }
      }
    }
  });

  return http;
}

function errorBody(data: unknown): ApiError {
  const bytes = data instanceof ArrayBuffer || Buffer.isBuffer(data);
  const body = bytes ? parseJson(new TextDecoder().decode(data)) : data;
  const nested = (body as { error?: unknown } | undefined)?.error;
  return (nested && typeof nested === 'object' ? nested : body ?? {}) as ApiError;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function formatError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const body = errorBody(err.response?.data);
    const { errorCode, code, requestId, currentVersion } = body;
    const context = Object.entries({ errorCode, code, requestId, currentVersion })
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ');
    const message = body.message ?? body.detail ?? body.title ?? err.message;
    const fields = body.details ?? body.errors;
    return `[${err.response?.status ?? 'network'}] ${message}${context ? ` (${context})` : ''}${fields ? ` ${JSON.stringify(fields)}` : ''}`;
  }
  return err instanceof Error ? err.message : String(err);
}
