// Optional integration suite. Run with jsdom 26 installed and Node.js 22+.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const vm=require('node:vm');
const fs=require('node:fs');
const {zipSync,strToU8}=require('../docs/vendor/fflate.js');
const fake=require('./fake.cjs');
const {setTimeout:pause}=require('node:timers/promises');
const load=name=>fs.readFileSync(__dirname+'/../docs/'+name,'utf8');
function deck(){
  const ids=Array.from({length:21},(_,i)=>i+1);
  const parts={
    'ppt/presentation.xml':strToU8('<slides xmlns:r="urn:r">'+ids.map(i=>'<sldId r:id="s'+i+'"/>').join('')+'</slides>'),
    'ppt/_rels/presentation.xml.rels':strToU8('<rels>'+ids.map(i=>'<Relationship Id="s'+i+'" Target="slides/slide'+i+'.xml"/>').join('')+'</rels>')
  };
  for(const i of ids)parts['ppt/slides/slide'+i+'.xml']=strToU8('<p><t>Slide '+i+'</t></p>');
  return new File([zipSync(parts)],'Lecture.pptx');
}
(async()=>{
  const dom=new JSDOM(load('index.html'),{runScripts:'outside-only'});
  const w=dom.window,doc=w.document,$=s=>doc.querySelector(s);
  const downloads=[],calls=[];
  let failOnce=true;
  Object.assign(w,{TextDecoder,TextEncoder,Uint8Array,Blob,scrollTo(){},Worker:class{
    async postMessage(r){
      calls.push(r.task);
      if (r.role==="chapter" && failOnce) {
        failOnce=false;
        return this.onmessage({data:{error:"[LIMIT]"}});
      }
      const answer=await fake.generate(r);
      if(r.role==='study')Object.assign(answer,{concept:'<b>Plain</b>',example:r.source.parts[0].text,solution:'steps',variant:'variation',variantAnswer:'answer'});
      this.onmessage({data:{answer}});
    }
    terminate(){}
  }});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.URL.createObjectURL=blob=>downloads.push(blob);
  w.HTMLAnchorElement.prototype.click=()=>{};
  w.navigator.gpu={};
  for(const script of doc.scripts)vm.runInContext(load(script.src.split('?')[0]),dom.getInternalVMContext());
  const act=a=>$('[data-act="'+a+'"]');
  async function upload(file){
    Object.defineProperty($('#files'),'files',{value:[file],configurable:true});
    await $('#files').onchange({target:$('#files')});
    assert.equal($('#alerts').textContent,'');
  }
  act('collapse').click();
  assert.ok(doc.body.classList.contains('navClosed'));
  act('expand').click();
  act('theme').click();
  assert.ok(doc.documentElement.classList.contains('light'));
  act('theme').click();
  assert.ok($('#current').hidden);
  await upload(new File(['Learn all topics'],'syllabus.txt'));
  assert.ok(act('plan').disabled);
  await upload(deck());
  assert.ok(!act('plan').disabled);
  act('plan').click();
  assert.match($('#summary').textContent,/8 个任务/);
  act('export').click();
  const plan=JSON.parse(await downloads[0].text());
  assert.deepEqual(plan.chunks.map(c=>c.parts.length),[1,10,10,1]);
  $('#run').click();
  await pause(30);
  assert.match($('#state').textContent,/编制章节卷 U1.*LIMIT/);
  assert.equal($('#run').textContent,'继续分析');
  assert.equal($('#meter').value,6);
  $('#run').click();
  await pause(30);
  assert.deepEqual(calls.slice(7),['U1','T']);
  assert.match($('#state').textContent,/已完成/);
  assert.ok($('.results').textContent.includes('<b>Plain</b>'));
  const tabs=doc.querySelectorAll('#answer nav button');
  assert.equal(tabs.length,5);
  tabs[1].click();
  assert.match($('.results').textContent,/variation/);
  $('.results article:last-child .tag').click();
  assert.match($('dialog').textContent,/Slide 21/);
  act('close').click();
  for(const i of [2,3,4]){
    tabs[i].click();
    assert.equal($('.results details').open,false);
    $('.results summary').click();
    assert.equal($('.results details').open,true);
  }
  $('.resultFooter button').click();
  assert.equal(JSON.parse(await downloads[1].text()).notes.length,3);
  failOnce=true;
  $('#run').click();
  await pause(30);
  assert.equal($('#run').textContent,'继续分析');
  $('#instruction').value='Focus on formulas.';
  $('#instruction').dispatchEvent(new w.Event('input'));
  assert.equal($('#run').textContent,'启动本地分析');
  const before=calls.length;
  $('#run').click();
  await pause(30);
  assert.equal(calls[before],'P');
  assert.match($('#state').textContent,/已完成/);
  $('#instruction').dispatchEvent(new w.Event('input'));
  assert.equal($('#answer').textContent,'');
  act('back').click();
  act('remove:0').click();
  act('plan').click();
  assert.match($('#jobs').textContent,/已跳过/);
  assert.equal(doc.querySelectorAll('.shortcut').length,1);
  act('new').click();
  assert.ok($('dialog').open);
  act('confirm').click();
  assert.ok(!$('#workspace').hidden && $('#review').hidden);
  assert.ok($('#current').hidden && act('plan').disabled);
  assert.equal($('#goal').value,'');
  dom.window.close();
  console.log('PASS PPTX + syllabus, plan, mock review, citations, answers, export, reset');
})().catch(e=>{console.error(e);process.exitCode=1;});
