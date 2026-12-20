import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes, createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker/index.mjs';

const legacyPassword=randomBytes(24).toString('base64url');
function setup(t){
  const db=new DatabaseSync(':memory:');
  for(const name of ['0000_archives','0001_accounts'])
    db.exec(readFileSync(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf8'));
  const env={
    ARCHIVE_DIGEST:createHash('sha256').update('exam-owner:'+legacyPassword).digest('hex'),
    AUTH_PEPPER:randomBytes(32).toString('hex'),
    DB:{
      prepare(sql){const s=db.prepare(sql);return {bind(...args){return {
        run:()=>({meta:s.run(...args)}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})
      }}}},
      batch(statements){return statements.map(s=>s.run());}
    }
  };
  const orig=crypto.getRandomValues.bind(crypto);
  t.mock.method(crypto,'getRandomValues',v=>v.length===5?v.fill(3):orig(v));
  async function send(route,method='GET',body,token='',origin='https://test.local'){
    const response=await worker.fetch(new Request('https://test.local/api/'+route,{
      method,headers:{origin,'X-Study-Session':token,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined
    }),env);
    return {status:response.status,...await response.json()};
  }
  async function auth(username,route='register',password='testing-password'){
    const {id}=await send('captcha');
    return send(route,'POST',{username,password,id,code:'33333'});
  }
  t.after(()=>db.close());
  return {db,send,auth};
}
const data={kind:'plan',title:'private',payload:{sources:['C1'],tasks:4,units:1,text:'must not persist'}};
test('Guest access does not create an account or allow cloud operations',async t=>{
  const {db,send}=setup(t);
  for(const method of ['GET','POST','DELETE'])assert.equal((await send('archives',method,method==='POST'?data:null)).status,401);
  assert.equal(db.prepare('SELECT count(*) AS n FROM study_users').get().n,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM review_archives').get().n,0);
  assert.equal((await send('login','POST',{},'','https://elsewhere.test')).status,403);
});
test('Image challenges expire, cannot be replayed and never expose the answer',async t=>{
  const {db,send}=setup(t);
  const result=await send('captcha');
  assert.deepEqual(Object.keys(result).sort(),['id','image','status']);
  assert.ok(result.image.startsWith('data:image/bmp;base64,'));
  const body={username:'testuser',password:'test-password',id:result.id,code:'11111'};
  assert.equal((await send('register','POST',body)).status,400);
  body.code='33333';
  assert.equal((await send('register','POST',body)).status,400);
  body.id=(await send('captcha')).id;
  db.exec('UPDATE study_challenges SET expires=1');
  assert.equal((await send('login','POST',body)).status,400);
});
test('Register and sign in with only local credentials. Keep archives private across users',async t=>{
  const {db,send,auth}=setup(t);
  const a=await auth('Student甲'),b=await auth('student乙');
  assert.equal(a.status,201);assert.equal(b.status,201);
  assert.equal((await auth('STUDENT甲')).status,409);
  assert.equal((await auth('student甲','login','wrong-password')).status,401);
  assert.equal((await auth('student乙','register','short')).status,400);
  const users=db.prepare('SELECT * FROM study_users').all();
  assert.notEqual(users[0].verifier,users[1].verifier);
  assert.ok(!JSON.stringify(users).includes('testing-password'));
  const created=await send('archives','POST',data,a.token);
  assert.equal(created.status,201);
  const path='archives/'+created.id;
  assert.equal((await send('archives','GET',null,b.token)).items.length,0);
  for(const method of ['GET','DELETE'])assert.equal((await send(path,method,null,b.token)).status,404);
  assert.equal((await send('logout','POST',null,a.token)).status,200);
  assert.equal((await send(path,'GET',null,a.token)).status,401);
  const again=await auth('student甲','login');
  assert.equal(again.status,200);
  assert.equal((await send(path,'GET',null,again.token)).payload.text,undefined);
  assert.equal((await send(path,'DELETE',null,again.token)).status,200);
  db.exec('UPDATE study_sessions SET expires=0');
  assert.equal((await send('archives','GET',null,again.token)).status,401);
});
test('Original archive namespace stays reserved, including normalized names',async t=>{
  const {db,send,auth}=setup(t);
  assert.equal((await auth('Ｅxam-owner')).status,409);
  assert.equal((await auth('exam-owner','login','wrong-password')).status,401);
  const owner=await auth('exam-owner','login',legacyPassword);
  assert.equal(owner.status,200);
  const created=await send('archives','POST',data,owner.token);
  assert.equal(db.prepare('SELECT owner FROM review_archives WHERE id=?').get(created.id).owner,'exam-owner');
});
test('Repeated image requests are bounded',async t=>{
  const {send}=setup(t);
  for(let i=0;i<40;i++)assert.equal((await send('captcha')).status,200);
  assert.equal((await send('captcha')).status,429);
});
