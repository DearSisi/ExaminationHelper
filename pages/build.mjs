// Produce a Pages-only tree. Never publish the Worker, migrations or secrets.
import {cp,readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
const out=resolve(process.argv[2]||'dist/pages');
await mkdir(out,{recursive:true});
await cp('docs',out,{recursive:true,filter:file=>!['panel.js','cloud.js','index.html'].includes(basename(file))});
await copyFile('pages/bridge.js',out+'/cloud.js');
const html=(await readFile('docs/index.html','utf8'))
  .replace("worker-src 'self'", "frame-src https://ai4examination.smart-frost-8889.chatgpt.site; worker-src 'self'");
await writeFile(out+'/index.html',html);
