// Store only a public Worker origin in the browser config, never credentials.
import {writeFile} from 'node:fs/promises';
const value=process.argv[2];
if(!value){console.error('Usage: node scripts/configure-chat-endpoint.mjs https://YOUR-WORKER.workers.dev');process.exit(1);}
const url=new URL(value);
if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/'){
  throw new Error('Use an HTTPS origin without path, query, fragment, or credentials.');
}
await writeFile(new URL('../dist/desk-chat-config.js',import.meta.url),`// Public API origin only. Never put credentials in this browser module.\nexport const CHAT_API_BASE = ${JSON.stringify(url.origin)};\n`);
console.log('Public chat endpoint configured. Add the website origin to ALLOWED_ORIGINS before deploying.');
