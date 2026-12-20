const Vault=(()=>{
  let session='', username='', revision=0;
  const link=$('#vault');
  const sources=()=>plan.chunks.map(c=>c.id+' · '+c.name+' · '+span(c));
  dialog.addEventListener('close',()=>revision++);
  const status=msg=>{const node=$('#cloudStatus');if(node)node.textContent=msg;};
  const end='<p id="cloudStatus" role="status"></p>';
  function setUser(token='',name=''){
    session=token;
    if(document.documentElement.classList.contains('accountFrame'))notify('state',{active:!!token});
    username=name;
    link.querySelector('span').textContent=token?'我的存档':'登录 / 注册';
    $('#guestHint').textContent=token?'已登录，保存后可在「我的存档」查看。':'访客刷新后不保留记录，登录后可保存。';
  }
  async function request(path='',method='GET',body,auth=true){
    const response=await fetch('/api/'+path,{
      method,headers:{...(auth&&session?{'X-Study-Session':session}:{}),...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error'
    });
    const result=await response.json().catch(()=>({error:'存档服务暂时不可用。'}));
    if(!response.ok||result.error){
      if(response.status===401 && auth)setUser();
      throw Error(result.error||'无法读取存档');
    }
    return result;
  }
  function archives(path='',method='GET',body){
    return request('archives'+path,method,body);
  }
  function login(next,signup=false,initialName=''){
    const rev=++revision;
    const active=()=>rev===revision&&dialog.open;
    const title=signup?'注册':'登录';
    show(signup?'创建个人账号':'登录个人账号',
      '<p class="notice">无需邮箱或手机号。'+(next?'登录后可继续保存这份记录。':'访客可直接学习，登录后可保存和查看历史。')+'</p>'+
      '<form id="cloudForm" class="authForm" method="post">'+
      '<label>用户名<input id="cloudUser" required maxlength="64" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="3–32 个字，可用汉字、字母、数字、_ 和 -"></label>'+
      '<label>密码<input id="cloudPass" required minlength="8" maxlength="128" type="password" autocomplete="'+(signup?'new-password':'current-password')+'" placeholder="8–128 个字符"></label>'+
      '<label for="cloudCode">图形验证码</label><div class="verifyRow"><input id="cloudCode" autocomplete="off" inputmode="numeric" required maxlength="5" pattern="[0-9]{5}" placeholder="5 位数字">'+
      '<img id="challenge" width="160" height="48" alt="五位数字验证码" hidden><button id="refreshCode" type="button" class="link">换一张</button></div>'+
      '<small>'+(signup?'请妥善保存密码，忘记后无法通过邮箱或手机找回。':'验证码 3 分钟有效。刷新页面后请重新登录。')+'</small>'+
      end+'<button class="primary" id="submitAuth" disabled>'+title+(signup?'并登录':'')+'</button></form>'+
      '<div class="authLinks"><button class="link" id="switchAuth">'+(signup?'已有账号，去登录':'没有账号？免费注册')+'</button>'+
      '<button class="link" data-act="close">继续访客使用</button></div>');
    const user=$('#cloudUser'),pass=$('#cloudPass'),code=$('#cloudCode'),image=$('#challenge');
    const submit=$('#submitAuth'),refresh=$('#refreshCode'),toggle=$('#switchAuth');
    user.value=initialName;
    let challengeId='';
    async function refreshImage(message=''){
      challengeId='';
      image.hidden=true;code.value='';submit.disabled=refresh.disabled=true;
      status(message||'正在获取验证码…');
      try{
        const challenge=await request('captcha','GET',undefined,false);
        if(!active())return;
        challengeId=challenge.id;
        image.src=challenge.image;
        image.hidden=false;submit.disabled=false;status(message);
      }catch(e){if(active())status(e.message+' 请点击「换一张」重试。');}
      finally{refresh.disabled=false;}
    }
    toggle.onclick=()=>login(next,!signup,user.value);
    refresh.onclick=()=>{refreshImage();code.focus();};
    $('#cloudForm').onsubmit=async event=>{
      event.preventDefault();
      if(!challengeId||submit.disabled)return;
      submit.disabled=toggle.disabled=refresh.disabled=true;
      status('正在验证…');
      try{
        const data=await request(signup?'register':'login','POST',{
          username:user.value.trim(),password:pass.value,id:challengeId,code:code.value.trim()
        },false);
        pass.value='';
        if(!active())return;
        setUser(data.token,data.username);
        if(next)next();else library();
      }catch(e){
        if(!active())return;
        toggle.disabled=false;
        await refreshImage(e.message);
        if(active())code.focus();
      }
    };
    user.focus();
    refreshImage();
  }
  async function library(data){
    if(!session)return login();
    const rev=++revision;
    show('我的存档','<div class="row"><small>'+esc(username)+'</small><button class="link" id="leaveVault">退出登录</button></div><div id="records"></div>'+end);
    $('#leaveVault').onclick=async()=>{
      const pending=request('logout','POST');
      setUser();
      dialog.close();
      try{await pending;say('已退出账号');}
      catch{say('已清除本页登录状态，未能确认服务器注销。');}
    };
    try{
      status('读取中…');
      const {items}=data||await archives();
      if(rev!==revision||!dialog.open)return;
      status(items.length?'':'还没有存档。查看复习计划后，选择“保存计划摘要”即可试用。');
      items.forEach(item=>{
        const row=document.createElement('div');
        row.className='archiveRow';
        row.innerHTML='<button class="link record"><b>'+esc(item.title)+'</b><small>'+
          (item.kind==='review'?'复习结果':'计划摘要')+' · '+esc(new Date(item.saved_at).toLocaleString('zh-CN'))+
          '</small></button><button class="link">删除</button>';
        row.firstChild.onclick=()=>read(item.id);
        row.lastChild.onclick=()=>remove(item);
        $('#records').append(row);
      });
    }catch(e){if(rev===revision)status(e.message);}
  }
  function remove(item){
    const rev=++revision;
    show('删除这份存档？','<p>'+esc(item.title)+' 将从云端移除，此操作无法撤销。</p><div class="actions"><button class="link" id="keep">取消</button><button class="primary" id="erase">确认删除</button></div>'+end);
    $('#keep').onclick=()=>library();
    $('#erase').onclick=async()=>{
      try{await archives('/'+item.id,'DELETE');if(rev===revision)library();}
      catch(e){if(rev===revision)status(e.message);}
    };
  }
  function renderText(kind,p){
    const lines=[];
    if(kind==='plan')lines.push(p.sources.length+' 个资料块 · '+p.tasks+' 个任务 · '+p.units+' 个复习单元','摘要仅保留分组与来源。再次分析时请重新添加课件。');
    else{
      if(p.scope)lines.push('Syllabus coverage',p.scope.text);
      for(const n of p.notes){
        lines.push('Concepts '+n.source,n.concept);
        if(n.example)lines.push('Exercise  '+n.example,n.solution,'Variation  '+n.variant,n.variantAnswer);
        lines.push('Practice  '+n.question,'Answer  '+n.answer,'');
      }
      function paper(title,qs){
        lines.push(title);
        qs.forEach((q,i)=>lines.push((i+1)+'. '+q.question+' ['+q.source+']','Answer  '+q.answer,''));
      }
      p.chapters.forEach((u,i)=>paper('Chapter test '+(i+1),u.questions));
      paper('Final exam',p.final);
    }
    return [...lines,'','Source index',...p.sources].join('\n');
  }
  async function read(id){
    const rev=++revision;
    try{
      status('读取中…');
      const data=await archives('/'+id);
      if(rev!==revision||!dialog.open)return;
      const body=renderText(data.kind,data.payload);
      show(data.title,'<div class="row"><button id="archives" class="link">返回存档</button><button id="saveCopy" class="link">下载文本</button></div><pre id="copyText"></pre>');
      $('#copyText').textContent=body;
      $('#archives').onclick=()=>library();
      $('#saveCopy').onclick=()=>{
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
        a.download='AI4Examination-'+data.kind+'.txt';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),15000);
      };
    }catch(e){if(rev===revision)status(e.message);}
  }
  function save(kind,payload){
    if(!session)return login(()=>save(kind,payload));
    const rev=++revision;
    const title=kind==='plan'?'计划摘要':'复习结果';
    show('保存'+title,'<p class="notice">'+(kind==='plan'?'将上传文件名、页码范围和任务数量。摘要不含课件正文，无法用来恢复原文件。':'将上传模型生成的讲解、例题、试卷、答案和来源索引，可能包含课件原文摘录。')+'</p>'+
      '<form id="cloudForm"><label>存档名称<input required id="recordName" maxlength="100"></label><button class="primary">确认保存</button></form>'+end);
    $('#recordName').value=title+' '+new Date().toLocaleString('zh-CN');
    $('#cloudForm').onsubmit=async e=>{
      e.preventDefault();
      const btn=$('#cloudForm button');
      btn.disabled=true;
      try{
        const title=$('#recordName').value.trim();
        const record=typeof payload==='function'?await payload():payload;
        if(rev!==revision||!dialog.open)return;
        await archives('','POST',{title,kind,payload:record});
        if(rev===revision){library();say('已保存到云端');}
      }catch(e){if(rev===revision)status(e.message);}
      finally{btn.disabled=false;}
    };
  }
  link.onclick=()=>library();
  $('#saveOutline').onclick=()=>save('plan',{sources:sources(),tasks:plan.tasks.length,units:plan.units.length});
  if(location.hash==='#cloud'||location.hash==='#login')login();
  if(location.hash==='#register')login(null,true);
  return {save,sources,library,login};
})();
