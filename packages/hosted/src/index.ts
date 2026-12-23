import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { cleanEnv, port, str, url } from 'envalid';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createOauthRouter, resolvePayzuToken, requestPublicUrl } from './oauth.js';
import { createProducts, type Product } from './products.js';

const env = cleanEnv(process.env, {
  PORT: port({ default: 8080 }),
  PAYZU_PIX_API_URL: url({ default: 'https://api.pix.payzu.com.br/v1', desc: 'Base URL of the PayZu Pix API' }),
  PAYZU_GATEWAY_API_URL: url({ default: 'https://api.payzu.io', desc: 'Base URL of the PayZu Gateway API' }),
  MCP_PUBLIC_URL: url({
    default: 'https://mcp.payzu.com.br',
    desc: 'Public base URL of this MCP server (OAuth issuer)',
  }),
  MCP_TOKEN_KEY: str({
    desc: '32-byte hex key for sealing OAuth tokens',
  }),
});

const tokenKey = Buffer.from(env.MCP_TOKEN_KEY, 'hex');
if (tokenKey.length !== 32) {
  throw new Error('MCP_TOKEN_KEY must be 32 bytes hex-encoded');
}

const products = createProducts({ pix: env.PAYZU_PIX_API_URL, gateway: env.PAYZU_GATEWAY_API_URL });

const app = express();
app.set('trust proxy', true);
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
  res.json({ status: 'ok', name: 'payzu-mcp', products: products.map(({ key }) => key) });
});

const assetsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

app.get(['/favicon.ico', '/favicon.png', '/icon.png', '/apple-touch-icon.png'], (_req, res) => {
  res.type('png').sendFile(join(assetsDir, 'icon.png'));
});

const BRAND_ASSETS: Record<string, { file: string; type: string }> = {
  'logo.png': { file: 'brand-logo.png', type: 'png' },
  'logo-dark.png': { file: 'brand-logo-dark.png', type: 'png' },
  'bg.jpg': { file: 'brand-bg.jpg', type: 'jpg' },
  'bg-dark.jpg': { file: 'brand-bg-dark.jpg', type: 'jpg' },
};

app.get('/brand/:name', (req, res) => {
  const asset = BRAND_ASSETS[req.params.name];
  if (!asset) {
    res.status(404).end();
    return;
  }
  res.type(asset.type).set('Cache-Control', 'public, max-age=86400').sendFile(join(assetsDir, asset.file));
});

app.get('/', (_req, res) => {
  res.redirect(301, 'https://ia.payzu.com.br/');
});

function extractBearer(header: string | undefined): string | undefined {
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return match?.[1];
}

async function handleMcp(product: Product, req: express.Request, res: express.Response) {
  const bearer = extractBearer(req.header('authorization'));
  const token = bearer ? resolvePayzuToken({ publicUrl: env.MCP_PUBLIC_URL, tokenKey, product }, bearer) : undefined;
  if (!token) {
    res
      .status(401)
      .set('WWW-Authenticate', `Bearer resource_metadata="${requestPublicUrl(req, env.MCP_PUBLIC_URL)}/.well-known/oauth-protected-resource${product.prefix}"`)
      .json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: `Missing or invalid credentials. Authenticate via OAuth or send "Authorization: Bearer <credential>" (create one in the dashboard: ${product.credential.url}).`,
        },
        id: null,
      });
    return;
  }

  const server = product.connect(token);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    process.stderr.write(`[payzu-mcp] ${product.key} request error: ${err instanceof Error ? err.message : String(err)}\n`);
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

for (const product of products) {
  app.use(createOauthRouter({ publicUrl: env.MCP_PUBLIC_URL, tokenKey, product }));
  app.route(`${product.prefix}/mcp`)
    .post(express.json({ limit: '2mb' }), (req, res) => handleMcp(product, req, res))
    .get(methodNotAllowed)
    .delete(methodNotAllowed);
}

app.listen(env.PORT, () => {
  process.stderr.write(`[payzu-mcp] listening on :${env.PORT}\n`);
});
