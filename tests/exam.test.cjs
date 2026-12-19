const test=require('node:test'), assert=require('node:assert/strict');
const P=require('../docs/plan.js'), fake=require('./fake.cjs');
function deck(n,type='pptx'){
  return {name:'lecture.'+type,type,role:'material',
    pages:Array.from({length:n},(_,i)=>({label:'slide '+(i+1),text:'Q'+(i+1)+'?'}))};
}
test('300 slides, three units, isolated contexts and one final paper',async()=>{
  const p=P.build([deck(300)],'只给我答案');
  assert.equal(p.chunks.length,30);
  assert.deepEqual(p.units.map(u=>u.sources.length),[10,10,10]);
  assert.deepEqual(p.tasks.at(-1).dependsOn,['P','U1','U2','U3']);
  const a=await P.run(p,{generate(r){
    if(r.role==='study') {
      assert.equal(r.source.parts.length,10);
      assert.equal(r.inputs.length,1);
    }
    assert.ok(!r.inputs.some(i=>i.note||i.questions));
    return fake.generate(r);
  }});
  assert.equal(a.notes.length,30);
  assert.equal(a.chapters.length,3);
  assert.ok(a.final.length);
});
test('Page windows survive gaps, oversized slides, trailing slides and file changes',()=>{
  for(const type of ['pdf','pptx','ppt']){
    const f=deck(21,type);
    f.pages.forEach((p,i)=>p.position=i);
    f.pages.splice(5,1);
    f.pages[0].text='x'.repeat(4002);
    const p=P.build([f,deck(1)]);
    assert.deepEqual(p.chunks.map(c=>c.parts[0].label),['slide 1','slide 1','slide 11','slide 21','slide 1']);
    assert.equal(p.units.length,2);
  }
});
test('Only the original exercise can be presented as a slide example',async()=>{
  const plan=P.build([deck(1)]);
  const withExample=example=>({async generate(r){
    const a=await fake.generate(r);
    return r.role==='study'?{...a,example,solution:'steps',variant:'variant',variantAnswer:'steps'}:a;
  }});
  await assert.rejects(P.run(plan,withExample('invented')),/无效/);
  await assert.rejects(P.run(plan,withExample('')),/无效/);
  const out=await P.run(plan,withExample('Q1?'));
  assert.equal(out.notes[0].variant,'variant');
});
test('No syllabus-only paper, missing section or foreign reference',async()=>{
  const scope={...deck(1),role:'syllabus'};
  await assert.rejects(P.run(P.build([scope]),fake),/至少一份课件/);
  const p=P.build([scope,deck(1)]);
  for(const role of ['study','chapter','final']){
    await assert.rejects(P.run(p,{async generate(r){
      const a=await fake.generate(r);
      if(r.role===role){
        if(role==='study') delete a.answer;
        else a.questions[0].source='C1';
      }
      return a;
    }}),/无效/);
  }
});
