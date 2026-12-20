// Account sessions belong to the study archive, independently of the public page.
const encoder=new TextEncoder();
const maxBytes=900000;
const reply=(body,status=200)=>Response.json(body,{status,headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer'
}});
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const digest=async text=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
async function keyed(secret,text){
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',key,encoder.encode(text)));
}
function equal(a,b){
  if(!b || a.length!==b.length)return false;
  const x=encoder.encode(a),y=encoder.encode(b);
  return crypto.subtle.timingSafeEqual?crypto.subtle.timingSafeEqual(x,y):x.reduce((v,n,i)=>v|(n^y[i]),0)===0;
}
async function verifier(password,salt,secret){
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  // Workers Web Crypto caps PBKDF2 at 100,000 iterations. Keep the pepper outside D1.
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256);
  return keyed(secret,'password:'+hex(bits));
}
async function permit(db,secret,scope,value,now,count,period){
  const window=Math.floor(now/period);
  const bucket=await keyed(secret,scope+':'+window+':'+value);
  const row=await db.prepare('INSERT INTO study_limits(bucket,attempts,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts')
    .bind(bucket,(window+1)*period,count).first();
  return !!row;
}

// Draw strokes into pixels. The response carries no text version of the answer.
const shapes=[
  '40 21 03 08 2a 4b 6a 88 83 61 40','13 40 4b 1b 7b','03 11 30 60 82 84 0b 8b',
  '01 30 60 82 84 55 35 66 88 8a 6b 2b 0a','6b 60 07 87','80 10 05 34 64 86 89 6b 2b 0a',
  '71 50 20 03 09 2b 6b 89 86 64 34 05','00 80 3b','35 12 30 60 82 74 16 08 2b 6b 89 87 35',
  '86 55 25 03 11 30 60 82 89 6b 2b'
];
function picture(code){
  const w=160,h=48, pixels=new Uint8Array(54+w*h*3), view=new DataView(pixels.buffer);
  pixels.set([66,77]);
  for(const [offset,n] of [[2,pixels.length],[10,54],[14,40],[18,w],[22,h]])view.setUint32(offset,n,true);
  view.setUint16(26,1,true);view.setUint16(28,24,true);
  pixels.fill(248,54);
  const pick=n=>Math.floor(Math.random()*n);
  function dot(x,y,r,color){
    x=Math.round(x);y=Math.round(y);
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      if(x+i>=0&&x+i<w&&y+j>=0&&y+j<h&&i*i+j*j<=r*r)
        pixels.set(color,54+3*((h-1-y-j)*w+x+i));
    }
  }
  for(let i=0;i<300;i++)dot(pick(w),pick(h),1,[228,209,205]);
  for(let i=0;i<5;i++){
    const sy=2.35+Math.random()*.5, tilt=(Math.random()-.5)*.65;
    const left=9+29*i+pick(4),top=7+pick(6),color=[110+pick(60),45+pick(40),40+pick(45)];
    const path=shapes[Number(code[i])].split(' ').map(pair=>{
      const [x,y]=Array.from(pair,v=>parseInt(v,16));
      return [left+x*2.3+(y-5)*tilt,top+y*sy+Math.random()];
    });
    for(let k=1;k<path.length;k++){
      const [x,y]=path[k-1],[dx,dy]=path[k];
      for(let t=0;t<=36;t++)dot(x+(dx-x)*t/36,y+(dy-y)*t/36,2,color);
    }
  }
  for(let i=0;i<2;i++){
    const phase=pick(20);
    for(let x=0;x<w;x++)dot(x,13+19*i+6*Math.sin(x/16+phase),0,[184,148,132]);
  }
  return 'data:image/bmp;base64,'+btoa(String.fromCharCode(...pixels));
}
const limited=()=>reply({error:'请求过于频繁，请稍后再试。'},429);
async function challenge(env,ip,now){
  const {DB:db,AUTH_PEPPER:secret}=env;
  if(!await permit(db,secret,'image',ip,now,40,300))return limited();
  const id=random(16);
  const code=Array.from(crypto.getRandomValues(new Uint8Array(5)),v=>String(v%10)).join('');
  const proof=await keyed(secret,'captcha:'+id+':'+code);
  await db.batch([
    db.prepare('DELETE FROM study_challenges WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM study_sessions WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM study_limits WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO study_challenges(id,proof,expires) VALUES(?,?,?)').bind(id,proof,now+180)
  ]);
  return reply({id,image:picture(code)});
}
async function authenticate(req,env,signup,ip,now){
  const {DB:db,AUTH_PEPPER:secret}=env;
  if(!await permit(db,secret,'auth',ip,now,25,300))return limited();
  const input=await bodyJson(req,2048);
  const {username,password,id,code}=input||{};
  if(typeof id!=='string'||!(/^[a-f0-9]{32}$/).test(id))return reply({error:'请获取验证码。'},400);
  // Consume on the first attempt, including failed answers.
  const row=await db.prepare('DELETE FROM study_challenges WHERE id=? RETURNING proof,expires').bind(id).first();
  if(!row||row.expires<=now||typeof code!=='string'||!/^\d{5}$/.test(code)||
    !equal(await keyed(secret,'captcha:'+id+':'+code),row.proof))
    return reply({error:'验证码不正确或已过期，请输入新验证码。'},400);
  const name=typeof username==='string'?username.normalize('NFKC').trim().toLowerCase():'';
  if(!/^[\p{L}\p{N}_-]{3,32}$/u.test(name)||typeof password!=='string'||password.length<8||password.length>128||!password.trim())
    return reply({error:'用户名需为 3–32 个字母、汉字、数字、下划线或短横线，密码需为 8–128 个字符。'},400);
  const taken=()=>reply({error:'该用户名已被使用，请更换或登录。'},409);
  const denied=()=>reply({error:'用户名或密码有误。'},401);
  const reserved='exam-owner';
  let owner;
  if(signup){
    if(name===reserved)return taken();
    if(!await permit(db,secret,'signup',ip,now,10,3600))return limited();
    const salt=random(16);
    const hash=await verifier(password,salt,secret);
    owner=crypto.randomUUID();
    const saved=await db.prepare('INSERT INTO study_users(id,username,salt,verifier,created_at) VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING')
      .bind(owner,name,salt,hash,now).run();
    if(!saved.meta.changes)return taken();
  }else{
    if(!await permit(db,secret,'account',name,now,12,300))return limited();
    if(name===reserved){
      if(!equal(await digest(name+':'+password),env.ARCHIVE_DIGEST))return denied();
      owner=reserved;
    }else{
      const user=await db.prepare('SELECT id,salt,verifier FROM study_users WHERE username=?').bind(name).first();
      const hash=await verifier(password,user?.salt||random(16),secret);
      if(!user||!equal(hash,user.verifier))return denied();
      owner=user.id;
    }
  }
  const token=random(32);
  await db.prepare('INSERT INTO study_sessions(digest,owner,username,expires) VALUES(?,?,?,?)')
    .bind(await digest(token),owner,name,now+43200).run();
  return reply({username:name,token},signup?201:200);
}
async function bodyJson(req,limit){
  if(!req.headers.get('content-type')?.startsWith('application/json')||!req.body)return null;
  if(Number(req.headers.get('content-length'))>limit)return null;
  const reader=req.body.getReader(),decoder=new TextDecoder();
  let bytes=0,text='';
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if((bytes+=value.length)>limit){await reader.cancel();return null;}
    text+=decoder.decode(value,{stream:true});
  }
  try{return JSON.parse(text+decoder.decode());}catch{return null;}
}
async function api(req,env,url){
  const origin=req.headers.get('origin');
  if(origin && origin!==url.origin)return reply({error:'请求来源不匹配'},403);
  const db=env.DB,now=Math.floor(Date.now()/1000);
  const ip=req.headers.get('CF-Connecting-IP')||'shared';
  const path=url.pathname;
  if(path==='/api/captcha' && req.method==='GET')return challenge(env,ip,now);
  if(['/api/register','/api/login'].includes(path)&&req.method==='POST')
    return authenticate(req,env,path==='/api/register',ip,now);
  const token=req.headers.get('X-Study-Session')||'';
  const expired=()=>reply({error:'请先登录，再访问个人存档。'},401);
  if(!/^[0-9a-f]{64}$/.test(token))return expired();
  const sessionId=await digest(token);
  if(path==='/api/logout'&&req.method==='POST'){
    await db.prepare('DELETE FROM study_sessions WHERE digest=?').bind(sessionId).run();
    return reply({ok:true});
  }
  const session=await db.prepare('SELECT owner FROM study_sessions WHERE digest=? AND expires>?').bind(sessionId,now).first();
  if(!session)return expired();
  const owner=session.owner;
  const match=url.pathname.match(/^\/api\/archives(?:\/([a-f0-9-]{36}))?$/);
  if(!match) return reply({error:'地址无效'},404);
  const id=match[1];
  if(req.method==='GET' && !id){
    const result=await db.prepare('SELECT id,title,kind,saved_at FROM review_archives WHERE owner=? ORDER BY saved_at DESC LIMIT 100').bind(owner).all();
    return reply({items:result.results});
  }
  if(req.method==='GET' && id){
    const row=await db.prepare('SELECT title,kind,payload,saved_at FROM review_archives WHERE owner=? AND id=?').bind(owner,id).first();
    return row?reply({...row,payload:JSON.parse(row.payload)}):reply({error:'找不到记录'},404);
  }
  if(req.method==='DELETE' && id){
    const res=await db.prepare('DELETE FROM review_archives WHERE owner=? AND id=?').bind(owner,id).run();
    return res.meta.changes?reply({deleted:true}):reply({error:'找不到记录'},404);
  }
  if(req.method!=='POST'||id) return reply({error:'不支持此操作'},405);
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'格式有误'},415);
  const tooLarge=()=>reply({error:'单次存档上限为 900 KB，请改用本机下载'},413);
  if(Number(req.headers.get('content-length'))>maxBytes)return tooLarge();
  const data=await bodyJson(req,maxBytes);
  if(!data)return reply({error:'存档格式有误或超过 900 KB。'},400);
  const {title,kind,payload}=data||{};
  if(typeof title!=='string'||!title.trim()||title.length>100||!['review','plan'].includes(kind)||
    !payload||!Array.isArray(payload.sources)||!payload.sources.length||payload.sources.some(s=>typeof s!=='string')||
    (kind==='review' && (!Array.isArray(payload.notes)||!Array.isArray(payload.chapters)||!Array.isArray(payload.final)))||
    (kind==='plan' && (!Number.isSafeInteger(payload.tasks)||!Number.isSafeInteger(payload.units))))
    return reply({error:'复习记录不完整'},400);
  // Select fields explicitly. Plan archives omit slide text, attachments and instructions.
  const {sources,tasks,units,notes,chapters,final,scope}=payload;
  const clean=kind==='plan'?{sources,tasks,units}:{sources,notes,chapters,final,scope};
  const key=crypto.randomUUID();
  const result=await db.prepare('INSERT INTO review_archives(id,owner,title,kind,saved_at,payload) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM review_archives WHERE owner=?)<100')
    .bind(key,owner,title.trim(),kind,new Date().toISOString(),JSON.stringify(clean),owner).run();
  if(!result.meta.changes)return reply({error:'已达 100 份存档上限，请先删除旧记录'},409);
  return reply({id:key},201);
}
// Allow only the project's Pages origin to embed this account UI. Its
// requests use this Worker's origin, so no cross-origin API grant is needed.
function accountPanel(){
  return new Response(`<!doctype html>
<html lang="zh-CN" class="accountFrame"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI4Examination 个人存档</title>
<link rel="stylesheet" href="/style.css?v=6">
<script defer src="/panel.js?v=35"></script><script defer src="/cloud.js?v=35"></script>
</head><body>
<button hidden id="vault"><span></span></button><span hidden id="guestHint"></span>
<button hidden id="saveOutline"></button>
<dialog aria-labelledby="dialogTitle"><div class="row"><h2 id="dialogTitle"></h2>
<button type="button" data-act="close" aria-label="关闭">关闭</button></div>
<div id="body"></div><div id="live" role="status"></div></dialog></body></html>`,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; frame-ancestors https://passmyexam.github.io; form-action 'none'; base-uri 'none'",
    'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff'
  }});
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/api/account-panel'&&request.method==='GET')return accountPanel();
    if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
    try{return await api(request,env,url);}
    catch{return reply({error:'存档服务暂时不可用，请稍后重试'},503);}
  }
};
