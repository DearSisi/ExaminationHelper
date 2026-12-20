// Produce a Pages-only tree. Never publish the Worker, migrations or secrets.
import {cp,readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
const out=resolve(process.argv[2]||'dist/pages');
await mkdir(out,{recursive:true});
await cp('docs',out,{recursive:true,filter:file=>!['panel.js','cloud.js','index.html'].includes(basename(file))});
await copyFile('pages/bridge.js',out+'/cloud.js');
const html=(await readFile('docs/index.html','utf8'))
  .replace("worker-src 'self'", "frame-src https://exam-slide-review.smart-frost-8889.chatgpt.site; worker-src 'self'")
  .replace('cloud.js?v=3','cloud.js?v=4').replace('style.css?v=3','style.css?v=4');
await writeFile(out+'/index.html',html);
