import { join } from 'node:path';
import express from 'express';
import { cleanEnv, port, str } from 'envalid';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Brand } from './brand.js';
import { createOauthRouter, resolveAuthorization, type OauthConfig } from './oauth.js';

const BRAND_ASSETS: Record<string, { file: string; type: string }> = {
  'logo.png': { file: 'brand-logo.png', type: 'png' },
  'logo-dark.png': { file: 'brand-logo-dark.png', type: 'png' },
  'bg.jpg': { file: 'brand-bg.jpg', type: 'jpg' },
  'bg-dark.jpg': { file: 'brand-bg-dark.jpg', type: 'jpg' },
};

async function handleMcp(config: OauthConfig, req: express.Request, res: express.Response) {
  const { brand, product } = config;
  const authorization = resolveAuthorization(config, req.get('authorization'));
  if (!authorization) {
    res
      .status(401)
      .set('WWW-Authenticate', `Bearer resource_metadata="${brand.publicUrl}/.well-known/oauth-protected-resource${product.prefix}"`)
      .json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: `Missing or invalid credentials. Authenticate via OAuth or send "Authorization: ${product.credential.scheme} <credential>" (${product.credential.helpUrl}).`,
        },
        id: null,
      });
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
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
}

const methodNotAllowed = (_req: express.Request, res: express.Response) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed. This server is stateless: send a POST.' },
    id: null,
  });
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
    res.type('png').sendFile(join(assetsDir, 'icon.png'));
  });

  app.get('/brand/:name', (req, res) => {
    const asset = BRAND_ASSETS[req.params.name];
    if (!asset) {
      res.status(404).end();
      return;
    }
    res.type(asset.type).set('Cache-Control', 'public, max-age=86400').sendFile(join(assetsDir, asset.file));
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
