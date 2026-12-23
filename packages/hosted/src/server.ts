import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import express from 'express';
import { cleanEnv, port, str } from 'envalid';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Brand } from './brand.js';
import { createOauthRouter, resolveAuthorization, type OauthConfig } from './oauth.js';

const BRAND_IMAGES = ['logo.png', 'logo-dark.png', 'bg.jpg', 'bg-dark.jpg'];

const refuse = (res: express.Response, status: number, code: number, message: string) => {
  res.status(status).json({ jsonrpc: '2.0', error: { code, message }, id: null });
};

async function handleMcp(config: OauthConfig, req: express.Request, res: express.Response) {
  const { brand, product } = config;
  const authorization = resolveAuthorization(config, req.get('authorization'));
  if (!authorization) {
    res.set('WWW-Authenticate', `Bearer resource_metadata="${brand.publicUrl}/.well-known/oauth-protected-resource${product.prefix}"`);
    refuse(res, 401, -32001, `Missing or invalid credentials. Authenticate via OAuth or send "Authorization: ${product.credential.scheme} <credential>" (${product.credential.helpUrl}).`);
    return;
  }
  // The rate limit counts HTTP requests, and every client reaches the API from one IP: a batch would spend the share of all.
  if (Array.isArray(req.body)) {
    refuse(res, 400, -32600, 'Batches are not accepted. Send one message per request.');
    return;
  }

  const server = product.createServer({ authorization, baseUrl: product.apiUrl });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    process.stderr.write(`[${brand.key}-mcp] ${product.key} request error: ${err instanceof Error ? err.message : String(err)}\n`);
    if (!res.headersSent) refuse(res, 500, -32603, 'Internal server error');
  }
}

const methodNotAllowed = (_req: express.Request, res: express.Response) => {
  refuse(res, 405, -32000, 'Method not allowed. This server is stateless: send a POST.');
};

/** Serves every product of a brand, with its consent page. `assetsDir` holds the images of the brand. */
export function startServer(brand: Brand, assetsDir: string) {
  const env = cleanEnv(process.env, {
    PORT: port({ default: 8080 }),
    MCP_TOKEN_KEY: str({ desc: '32-byte hex key for sealing OAuth tokens' }),
  });
  const tokenKey = Buffer.from(env.MCP_TOKEN_KEY, 'hex');
  if (tokenKey.length !== 32) {
    throw new Error('MCP_TOKEN_KEY must be 32 bytes hex-encoded');
  }

  const icon = readFileSync(join(assetsDir, 'icon.png'));
  const images = new Map(BRAND_IMAGES.map((name) => [name, readFileSync(join(assetsDir, `brand-${name}`))]));

  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', name: `${brand.key}-mcp`, products: brand.products.map(({ key }) => key) });
  });

  app.get(['/favicon.ico', '/favicon.png', '/icon.png', '/apple-touch-icon.png'], (_req, res) => {
    res.type('png').send(icon);
  });

  app.get('/brand/:name', (req, res) => {
    const image = images.get(req.params.name);
    if (!image) {
      res.status(404).end();
      return;
    }
    res.type(extname(req.params.name)).set('Cache-Control', 'public, max-age=86400').send(image);
  });

  app.get('/', (_req, res) => {
    res.redirect(301, brand.home);
  });

  for (const product of brand.products) {
    const config = { tokenKey, brand, product };
    app.use(createOauthRouter(config));
    app.route(`${product.prefix}/mcp`)
      .post(express.json({ limit: '2mb' }), (req, res) => handleMcp(config, req, res))
      .get(methodNotAllowed)
      .delete(methodNotAllowed);
  }

  app.listen(env.PORT, () => {
    process.stderr.write(`[${brand.key}-mcp] listening on :${env.PORT}\n`);
  });
}
