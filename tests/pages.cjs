// Load the real Pages bundle and account panel in separate DOMs and exercise
// the same origin/source checks used by the browser's message channel.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs'),vm=require('node:vm');
const tick=()=>new Promise(resolve=>setTimeout(resolve,50));
const host='https://exam-slide-review.smart-frost-8889.chatgpt.site',origin='https://dearsisi.github.io';
function surface(html,url){
  const dom=new JSDOM(html,{url,runScripts:'outside-only'}),w=dom.window;
  Object.assign(w,{TextEncoder,TextDecoder,Blob,Uint8Array,scrollTo(){},requestAnimationFrame:f=>setTimeout(f,1),
    ResizeObserver:class{observe(){}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  return {dom,w,$:s=>w.document.querySelector(s),start(dir){
    for(const s of w.document.scripts)vm.runInContext(fs.readFileSync(dir+'/'+s.getAttribute('src').split('?')[0],'utf8'),dom.getInternalVMContext());
  }};
}
(async()=>{
  const worker=(await import('../worker/index.mjs')).default;
  const page=surface(fs.readFileSync('dist/pages/index.html','utf8'),origin+'/ExaminationHelper/');
  const panel=await worker.fetch(new Request(host+'/api/account-panel'),{});
  assert.ok(panel.headers.get('Content-Security-Policy').includes('frame-ancestors '+origin));
  const child=surface(await panel.text(),host+'/api/account-panel');
  page.start('dist/pages');
  const frame=page.$('#accountSheet iframe');
  assert.equal(frame.getAttribute('src'),null);
  const input=page.$('#files');
  Object.defineProperty(input,'files',{value:[new File(['local lecture'],'demo.txt')]});
  await input.onchange({target:input});
  page.$('[data-act="plan"]').click();
  assert.equal(frame.getAttribute('src'),null);
  page.$('#saveOutline').click();assert.equal(frame.src,host+'/api/account-panel');
  let sent=0,saved=0;
  const message=(dest,source,from,data)=>dest.dispatchEvent(new dest.MessageEvent('message',{source,origin:from,data}));
  const parentProxy={postMessage(data,to){
    assert.equal(to,origin);
    assert.doesNotMatch(JSON.stringify(data),/testing-password|private-session/);
    message(page.w,frame.contentWindow,host,data);
  }};
  child.w.parent=parentProxy;
  frame.contentWindow.postMessage=(data,to)=>{
    assert.equal(to,host);
    if(data.action==='payload')sent++;
    message(child.w,parentProxy,origin,data);
  };
  message(page.w,frame.contentWindow,'https://other.example',{action:'ready'});
  assert.ok(frame.hidden);
  child.w.fetch=async(path,opts)=>{
    if(path==='/api/captcha')return Response.json({id:'test',image:'data:image/bmp;base64,Qk0='});
    if(path==='/api/login')return Response.json({username:'testing',token:'private-session'});
    assert.equal(opts.headers['X-Study-Session'],'private-session');
    if(opts.method==='POST'){
      saved++;const record=JSON.parse(opts.body);
      assert.match(record.payload.sources[0],/demo.txt/);
      assert.ok(!opts.body.includes('local lecture'));
      return Response.json({id:'1'});
    }
    return Response.json({items:[]});
  };
  child.start('docs');
  child.w.dispatchEvent(new child.w.Event('DOMContentLoaded'));
  await tick();assert.ok(!frame.hidden);
  child.$('#cloudUser').value='testing';child.$('#cloudPass').value='testing-password';
  child.$('#cloudCode').value='12345';child.$('#submitAuth').click();await tick();
  assert.equal(sent,0);assert.equal(page.$('#vault span').textContent,'我的存档');
  child.$('#cloudForm button').click();await tick();
  assert.equal(sent,1);assert.equal(saved,1);
  child.$('[data-act="close"]').click();
  assert.equal(page.$('#accountSheet').open,false);
  page.dom.window.close();child.dom.window.close();
  console.log('PASS guest study, account frame, isolated credentials, opt-in transfer and close');
})().catch(e=>{console.error(e);process.exitCode=1});
