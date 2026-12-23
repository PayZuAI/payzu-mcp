import { randomUUID } from 'node:crypto';
import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { VERSION } from './version.js';

export interface PayzuError {
  statusCode: number;
  error: string;
  message: string;
  errorCode?: string;
  requestId?: string;
}

export interface HttpConfig {
  token: string;
  baseUrl: string;
}

const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const RETRY_METHODS = new Set(['get', 'head', 'options']);
const MAX_RETRIES = 3;
const API_PATH = /^(?:\/[\w-]+)+$/;

// Only these templates may reach stderr, even if a new tool embeds data in its URL.
const READ_ROUTES = [
  '/pix', '/pix/key', '/pix/qr-code/:id', '/proof/:id', '/withdraw', '/withdraw/proof/:id',
  '/internal-transfer', '/user', '/user/balance', '/user/summary', '/user/pix-keys',
  '/user/whitelist/cnpj', '/user/whitelist/pix-key', '/user/webhooks/sent/quantity',
  '/user/webhooks/:id/sent/:callbackId', '/user/infractions/:id/defenses', '/user/infractions/:id/defenses/:defenseId',
  ...['transactions', 'report', 'callbacks', 'bank-statements', 'deposit-pending', 'webhooks', 'infractions']
    .flatMap((name) => [`/user/${name}`, `/user/${name}/:id`]),
].map((route) => ({ route, pattern: new RegExp(`^${route.replace(/:\w+/g, '[^/]+')}$`) }));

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

export function createHttp({ token, baseUrl }: HttpConfig): AxiosInstance {
  const http = axios.create({
    baseURL: baseUrl,
    timeout: 30_000,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `payzu-mcp-pix/${VERSION}`,
    },
  });

  http.interceptors.request.use((cfg) => {
    // An id with "../" or "?" would reach a different route from the one the user approved.
    if (!API_PATH.test(cfg.url ?? '')) {
      throw new Error('Identificador inválido: use só letras, números, hífen e sublinhado.');
    }
    return Object.assign(cfg, { __startedAt: performance.now() });
  });
  http.interceptors.response.use(undefined, async (err: AxiosError<PayzuError>) => {
    const cfg = err.config as RetryConfig | undefined;
    if (!cfg || cfg.__retrying) throw err;
    const method = (cfg.method ?? 'get').toLowerCase();
    let status = err.response?.status;
    if (!RETRY_METHODS.has(method) || !RETRY_STATUSES.has(status ?? 0)) throw err;

    // The original interceptor owns the entire sequence, including failures without an Axios config.
    cfg.__retrying = true;
    const correlationId = randomUUID();
    const route = READ_ROUTES.find(({ pattern }) => pattern.test(cfg.url ?? ''))?.route ?? 'unknown';
    let attempt = 1;
    let startedAt = cfg.__startedAt;

    function log(outcome: 'retry_scheduled' | 'success' | 'failed', retryInMs?: number) {
      process.stderr.write(JSON.stringify({
        event: 'pix.http.retry', correlationId, method, route, attempt, outcome,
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

function errorBody(data: unknown): PayzuError | undefined {
  if (!(data instanceof ArrayBuffer || Buffer.isBuffer(data))) return data as PayzuError | undefined;
  try {
    return JSON.parse(new TextDecoder().decode(data)) as PayzuError;
  } catch {
    return undefined;
  }
}

export function formatError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = errorBody(err.response?.data);
    const status = err.response?.status ?? 'network';
    const message = data?.message ?? err.message;
    const details = [
      data?.errorCode ? `errorCode=${data.errorCode}` : '',
      data?.requestId ? `requestId=${data.requestId}` : '',
    ].filter(Boolean).join(', ');
    return details ? `[${status}] ${message} (${details})` : `[${status}] ${message}`;
  }
  return err instanceof Error ? err.message : String(err);
}
