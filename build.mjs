import { cp,mkdir,copyFile } from 'node:fs/promises';
await mkdir('dist/server',{recursive:true});
await cp('docs','dist/client',{recursive:true});
await cp('drizzle','dist/drizzle',{recursive:true});
await copyFile('worker/index.mjs','dist/server/index.js');
