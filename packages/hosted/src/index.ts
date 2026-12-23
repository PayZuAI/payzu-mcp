import { fileURLToPath } from 'node:url';
import { payzu } from './payzu.js';
import { startServer } from './server.js';

startServer(payzu, fileURLToPath(new URL('../assets', import.meta.url)));
