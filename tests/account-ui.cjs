// DOM integration checks for guest access, signup and the save-after-login flow.
const {JSDOM}=require('jsdom'), assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const load=name=>fs.readFileSync(__dirname+'/../docs/'+name,'utf8');
const tick=()=>new Promise(r=>setTimeout(r,25));
const dom=new JSDOM(load('index.html'),{runScripts:'outside-only',url:'https://test.local/'});
const w=dom.window,d=w.document,$=s=>d.querySelector(s);
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
let store=[],requests=0,seq=0;
Object.assign(w,{TextEncoder,TextDecoder,Blob,Uint8Array,scrollTo(){},fetch:async(path,opts)=>{
  requests++;
  if(path==='/api/captcha')return Response.json({id:String(++seq),image:'data:image/bmp;base64,Qk0='});
  if(path==='/api/register'){
    const body=JSON.parse(opts.body);
    assert.deepEqual(Object.keys(body).sort(),['code','id','password','username']);
    if(body.code!=='33333')return Response.json({error:'验证码错误'},{status:400});
    return Response.json({token:'local-test',username:body.username},{status:201});
  }
  assert.equal(opts.headers['X-Study-Session'],'local-test');
  if(path==='/api/logout')return Response.json({ok:true});
  if(opts.method==='POST'){
    const data=JSON.parse(opts.body);
    assert.ok(!JSON.stringify(data).includes('test content'));
    store.push({...data,id:'1',saved_at:new Date().toISOString()});
    return Response.json({id:'1'});
  }
  if(opts.method==='DELETE'){store=[];return Response.json({deleted:true});}
  return Response.json(path.endsWith('/1')?store[0]:{items:store});
}});
for(const s of d.scripts)vm.runInContext(load(s.getAttribute('src').split('?')[0]),dom.getInternalVMContext());
(async()=>{
  assert.ok(!$('dialog').open);
  Object.defineProperty($('#files'),'files',{value:[new File(['test content'],'Intro.txt')]});
  await $('#files').onchange({target:$('#files')});
  $('[data-act="plan"]').click();
  assert.equal(requests,0);
  $('#saveOutline').click();await tick();
  assert.equal($('#cloudForm').querySelectorAll('input').length,3);
  $('#switchAuth').click();await tick();
  $('#cloudUser').value='test-user';$('#cloudPass').value='demo-password';$('#cloudCode').value='11111';
  $('#submitAuth').click();await tick();
  assert.match($('#cloudStatus').textContent,/验证码错误/);assert.equal(seq,3);
  $('#cloudCode').value='33333';$('#submitAuth').click();await tick();
  assert.equal(store.length,0);
  $('#cloudForm button').click();await tick();
  assert.equal(store.length,1);$('.record').click();await tick();
  assert.match($('#copyText').textContent,/Intro.txt/);
  $('#archives').click();await tick();$('.archiveRow button:last-child').click();$('#erase').click();await tick();
  assert.equal(store.length,0);$('#leaveVault').click();await tick();$('#vault').click();await tick();assert.ok($('#cloudUser'));
  dom.window.close();console.log('PASS guest, signup, captcha refresh, save, open, delete and logout');
})().catch(e=>{console.error(e);process.exitCode=1;});
