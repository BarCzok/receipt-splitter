import { buildApp } from './app.mts';
import { readConfig, listenHost } from './config.mts';

const config = readConfig();
const app = buildApp(config);
const host = listenHost(process.argv.slice(2), process.env.NODE_ENV);
await app.listen({ port: config.port, host });
console.log(`splitIt API listening on http://${host}:${config.port}`);
