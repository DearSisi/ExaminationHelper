const test=require('node:test'), assert=require('node:assert/strict'), P=require('../docs/plan.js')
const file=(role,text)=>({name:role,role,pages:[{label:'Slide 1',text}]})
const material=file('material','a'.repeat(22000)),scope=file('syllabus','b')
test('No inferred scope, merge across six chunks',()=>{
 const p=P.build([material]);assert.equal(p.chunks.length,6);assert.ok(p.tasks.some(t=>t.role==='merge'));assert.ok(!p.tasks.some(t=>t.role==='scope'))
})
test('Unrecognized source stops the run',async()=>assert.rejects(P.run(P.build([material]),{generate:async()=>({text:'test',citations:['C999']})}),/无效/))
test('Scope precedes material; final sources survive merges',async()=>{
 const p=P.build([material,scope]),done=[]
 const answer=await P.run(p,{generate:async r=>{
 if(r.role==='study')assert.ok(done.includes('G'))
 return {text:'test',citations:[...r.inputs.flatMap(i=>i.citations),...(r.source?[r.source.id]:[])]}
 }},{onProgress:i=>done.push(i)})
 assert.equal(answer.citations.length,7);assert.equal(done.at(-1),'T')
})
test('Stop before running',async()=>assert.rejects(P.run(P.build([scope]),{generate(){}},{signal:AbortSignal.abort()}),{name:'AbortError'}))
