const test=require('node:test');
const assert=require('node:assert/strict');
const {build,run,limit}=require('../docs/plan.js');
const {read,legacy}=require('../docs/extract.js');
const source=(text,role='material',name='upload')=>({role,name,pages:[{label:'P1',text}]});
const mock={generate:async({source,inputs})=>({
  text:'test output',citations:source?[source.id]:inputs.flatMap(i=>i.citations)
})};
test('No plan without an upload, no inferred scope without a syllabus',()=>{
  assert.throws(()=>build([]));
  const plan=build([source('abc')]);
  assert.match(plan.instruction,/未提供课程大纲/);
  assert.deepEqual(plan.tasks.map(t=>t.role),['instruction','study','template']);
});
test('Split text by source without loss, including surrogate pairs',()=>{
  const a='x'.repeat(limit-1)+'🙂'+'段落。'.repeat(5600);
  const {chunks}=build([source(a),source('独立来源')]);
  assert.ok(chunks.every(c=>c.length<=limit&&c.parts.length<=32));
  assert.equal(chunks.filter(c=>c.fileIndex===0).flatMap(c=>c.parts.map(p=>p.text)).join(''),a);
  assert.ok(chunks.every(c=>c.parts.every(p=>p.text.isWellFormed())));
  assert.equal(chunks.at(-1).parts[0].text,'独立来源');
});
test('Preserve original positions across the 32-part boundary',()=>{
  const f=source('a');
  f.pages=Array.from({length:67},(_,i)=>({label:'P'+(i+1),text:String(i)}));
  const plan=build([f]);
  assert.deepEqual(plan.chunks.map(c=>c.parts.length),[32,32,3]);
  assert.equal(plan.chunks[2].parts[0].label,'P65');
});
test('Syllabus comes before slide analysis and is removed on rebuild',()=>{
  const f=source('slides'),s=source('specific scope','syllabus','syllabus');
  const old=build([f,s],'my goal');
  assert.deepEqual(old.tasks.find(t=>t.role==='study').dependsOn,['P','G']);
  assert.match(old.instruction,/my goal/);
  assert.ok(!JSON.stringify(build([f])).includes('specific scope'));
});
test('No model by default, and no fabricated source IDs accepted',async()=>{
  const p=build([source('input')]);
  await assert.rejects(run(p),/未接入/);
  await assert.rejects(run(p,{generate:async()=>({text:'result',citations:['C999']})}),/无效/);
  await assert.rejects(run(p,{generate:async()=>({text:'',citations:[]})}),/无效/);
});
test('Limit parallelism, preserve provenance and bound merge fan-in',async()=>{
  const p=build([source('a'.repeat(29*limit)),source('b'.repeat(7*limit),'syllabus')]);
  assert.ok(p.tasks.filter(t=>t.role==='merge').every(t=>t.dependsOn.length<=4));
  let live=0,peak=0;
  const result=await run(p,{async generate(req){
    peak=Math.max(peak,++live);
    await new Promise(resolve=>setImmediate(resolve));
    live--;return mock.generate(req);
  }});
  assert.equal(peak,3);
  assert.deepEqual(new Set(result.citations),new Set(p.chunks.map(c=>c.id)));
});
test('Cancellation and broken dependencies do not produce final output',async()=>{
  const p=build([source('data')]);
  await assert.rejects(run(p,mock,{signal:AbortSignal.abort()}),{name:'AbortError'});
  p.tasks[0].dependsOn=['unknown'];
  await assert.rejects(run(p,mock),/依赖/);
});
test('Reject bad and oversized input, keep plain text literal',async()=>{
  await assert.rejects(read(new File([],'empty.txt')),/为空/);
  await assert.rejects(read(new File(['a'],'file.exe')),/格式/);
  await assert.rejects(read({name:'big.pptx',size:41*1024*1024}),/40 MB/);
  const text=await read(new File(['<b>text</b>\n\nNext'],'Syllabus.md'));
  assert.equal(text.role,'syllabus');
  assert.equal(text.pages[0].text,'<b>text</b>');
  assert.equal(text.pages.length,2);
});
test('Legacy PPT selects the slide referenced by the last edit',()=>{
  const CFB=globalThis.CFB=require('../docs/vendor/cfb.js');
  const doc=Buffer.alloc(512),user=Buffer.alloc(32);
  function rec(pos,type,len,flags=0){
    doc.writeUInt16LE(flags,pos);doc.writeUInt16LE(type,pos+2);doc.writeUInt32LE(len,pos+4);
  }
  user.writeUInt32LE(400,16);
  rec(400,4085,28);doc.writeUInt32LE(300,420);doc.writeUInt32LE(1,424);
  rec(300,6002,12);doc.writeUInt32LE((2<<20)|1,308);doc.writeUInt32LE(10,312);doc.writeUInt32LE(100,316);
  rec(10,1000,36,15);rec(18,4080,28,15);rec(26,1011,20);doc.writeUInt32LE(2,34);
  rec(100,1006,18,15);rec(108,4000,10);doc.write('Slide',116,'utf16le');
  rec(160,4008,3);doc.write('old',168);
  const compound=CFB.utils.cfb_new();
  CFB.utils.cfb_add(compound,'Current User',user);
  CFB.utils.cfb_add(compound,'PowerPoint Document',doc);
  assert.deepEqual(legacy(CFB.write(compound,{type:'array'})),[{label:'幻灯片 1',text:'Slide'}]);
});
