import { buildApp } from './app.mts';
import { readConfig } from './config.mts';

const config = readConfig();
const app = buildApp(config);
await app.listen({ port: config.port, host: '127.0.0.1' });
console.log(`splitIt API listening on http://127.0.0.1:${config.port}`);
