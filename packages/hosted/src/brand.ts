import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import type { Connection } from '@payzu/mcp-core/http.js';

interface Credential {
  /** `Basic` sends the two fields together, as `id:secret`. */
  scheme: 'Bearer' | 'Basic';
  fields: readonly { name: string; label: string }[];
  url: string;
  urlLabel: string;
  helpUrl: string;
}

/** Cash-out never runs here: one egress IP would defeat the IP allowlist of each account. */
export interface Product {
  key: string;
  title: string;
  /** Path of every route of the product: empty for the first one published. */
  prefix: string;
  apiUrl: string;
  /** Read-only route that answers 200 only to a valid credential. */
  accountPath: string;
  docs: string;
  permissions: readonly string[];
  credential: Credential;
  createServer(connection: Connection): McpServer | Server;
}

export interface Brand {
  key: string;
  name: string;
  publicUrl: string;
  home: string;
  /** Primary color as `H S% L%`. */
  color: { light: string; dark: string };
  panel: { title: string; text: string; signature: string };
  products: readonly Product[];
}
