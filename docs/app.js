const icons={
 home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
 wrong:'M5 3h14v19l-7-4-7 4z M10 8l4 4m0-4-4 4',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6 M12 7v6l4 2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17h.01',
 calendar:'M4 5h16a1 1 0 0 1 1 1v14H3V6a1 1 0 0 1 1-1 M7 3v4m10-4v4M3 10h18',
 math:'M3 7h7M6.5 3.5v7M15 7h6M4 15l5 5m0-5-5 5M15 16h6m-6 4h6',
 text:'M3 6h18M12 3v3M6 6q3 12 15 15M18 6Q15 18 3 21',
 atom:'M12 12h.1M21 17C17 23-1 10 3 6S25 12 21 17ZM3 17C7 23 25 10 21 6S-1 12 3 17ZM12 2a4 10 0 1 0 .01 0',
 check:'m5 12 5 5 9-10',close:'M6 6l12 12M18 6 6 18',
 play:'M6 4l13 8-13 8z', edit:'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
 chart:'M4 20v-7M12 20V4M20 20V9',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'
};
const icon=(key,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
const labels={home:'学习概览',book:'练习题库',wrong:'错题本',history:'练习记录'};
const main=document.querySelector('main'), dialog=document.querySelector('dialog');
const key='examhelper.v1';
let state=fresh(),warning='',page='home',report;
try{
  const raw=localStorage.getItem(key);
  if(raw) state=restore(raw);
}catch{warning='无法读取上次记录，当前练习将在此页面继续。'}
function save(){
  try{localStorage.setItem(key,JSON.stringify(state));}
  catch{warning='浏览器未能保存记录，请在关闭页面前完成练习。';}
}
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,title,cls='primary')=>`<button class="${cls}" data-do="${action}">${title}</button>`;
const bySubject=id=>sets.find(s=>s.id===id);
const dateLabel=d=>`${d.getMonth()+1}月${d.getDate()}日`;
const dayNames='日一二三四五六';
function subjects(){
 return `<div class="subjects">${sets.map(s=>{
  const n=s.rows.filter((_,i)=>state.seen.includes(s.id+i)).length;
  return `<button class="subject" data-do="set:${s.id}">
   <span class="tile ${s.color}">${icon(s.icon,25)}</span>
   <span class="desc"><strong>${s.name}</strong><span>${s.topic}</span></span>
   <span class="meta">${n} / ${s.rows.length} 题</span>
   <span class="track"><i style="width:${100*n/s.rows.length}%"></i></span></button>`;
 }).join('')}</div>`;
}
function week(){
 const days=Array.from({length:7},(_,i)=>{
  const d=new Date();d.setDate(d.getDate()-6+i);
  return {d,n:state.days[dateKey(d)]||0};
 });
 const max=Math.max(5,...days.map(d=>d.n));
 return `<section class="card week"><h2>近七天练习</h2>
  <p class="total"><strong>${days.reduce((sum,d)=>sum+d.n,0)}</strong> 题</p>
  <div class="chart">${days.map(({d,n},i)=>`<div class="bar ${i===6?'today':''}" aria-label="${dateLabel(d)}完成 ${n} 题"><small>${n}</small><span style="height:${Math.max(4,74*n/max)}px"></span><em>${i===6?'今天':'周'+dayNames[d.getDay()]}</em></div>`).join('')}</div>
  <div class="stats"><span>已完成 <b>${state.history.length}</b> 组</span><span>待复习 <b>${state.wrong.length}</b> 题</span></div></section>`;
}
function dashboard(){
 const a=state.active,d=new Date();
 const done=state.history.some(r=>r.name==='每日练习'&&dateKey(new Date(r.at))===dateKey(d));
 return `<div class="title"><h1>学习概览</h1><span>${icon('calendar',17)}${dateLabel(d)}　星期${dayNames[d.getDay()]}</span></div>
 <section class="hero"><div class="heroText"><div class="kicker">${icon('edit',17)}${a?'正在进行':done?'今日已完成':'每日练习'}</div>
 <h2>${a?escapeText(a.name):done?'今天的练习已完成':'今天，先练 5 道题'}</h2>
 <p>${a?`第 ${a.answers.length+1} 题，共 ${a.ids.length} 题 · 进度已保留`:done?'查看答题解析，巩固今天的知识点。':'四科混合练习，约 5 分钟。每题都有解析。'}</p>
 ${button(a?'resume':done?'dailyResult':'daily',icon(a?'play':done?'history':'edit',18)+(a?'继续练习':done?'查看结果':'开始练习'))}</div>
 <img src="./study.svg" alt=""></section>
 <div class="lower"><section><div class="sectionTitle"><h2>专项练习</h2>${button('book','全部题库','link')}</div>${subjects()}</section>${week()}</div>`;
}
function empty(symbol,title,body){
 return `<section class="card empty">${icon(symbol,40)}<h2>${title}</h2><p>${body}</p>${button(state.active?'resume':'daily',state.active?'继续练习':'开始每日练习')}</section>`;
}
function listPage(){
 const failed=page==='wrong',items=failed?state.wrong:state.history;
 const heading=`<div class="title"><h1>${labels[page]}</h1>${failed&&items.length?button('retry','重练错题'):''}</div>`;
 if(page==='book') return heading+`<section class="card library"><h2>按学科练习</h2><p>选择一个学科，完成 5 道单选题。进度按已作答的不同题目计算。</p>${subjects()}</section>`;
 if(!items.length) return heading+empty(page,failed?'暂时没有错题':'还没有练习记录',failed?'答错的题目会放在这里，重练答对后自动移出。':'完成一组练习后，可以在这里回看分数和解析。');
 return heading+`<section class="card rows">${items.map((r,i)=>{
 if(failed){
  const q=bank[r],s=bySubject(q.subject);
  return `<div class="row"><span class="tile ${s.color}">${icon(s.icon)}</span><div><small>${s.name}</small><strong>${q.prompt}</strong></div>${button('one:'+r,'重练','soft')}</div>`;
 }
 const d=new Date(r.at);
 return `<div class="row"><div><strong>${escapeText(r.name)}</strong><small>${d.toLocaleString('zh-CN',{hour12:false})}</small></div><b>${r.score} / ${r.ids.length} 题正确</b>${button('report:'+i,'查看解析','soft')}</div>`;
 }).join('')}</section>`;
}
function quiz(){
 const a=state.active,i=a.answers.length,q=bank[a.ids[i]],correct=q.answer===a.choice, last=i===a.ids.length-1;
 return `<div class="narrow"><div class="title"><h1>${escapeText(a.name)}</h1>${button('home','稍后继续','soft')}</div>
 <section class="card quiz"><div class="qmeta"><b>${bySubject(q.subject).name} · 单选题</b><span>第 ${i+1} / ${a.ids.length} 题</span></div>
 <div class="track"><i style="width:${100*(i+Number(!!a.checked))/a.ids.length}%"></i></div>
 <h2>${q.prompt}</h2><div class="choices">${q.choices.map((c,j)=>{
  const selected=a.choice===j,cls=a.checked?(q.answer===j?'right':selected?'bad':''):selected?'selected':'';
  return `<button class="choice ${cls}" data-do="choose:${j}" aria-pressed="${selected}" ${a.checked?'disabled':''}><span>${'ABCD'[j]}</span>${c}${cls==='right'?icon('check'):cls==='bad'?icon('close'):''}</button>`;
 }).join('')}</div>
 ${a.checked?`<div role="status" class="explain"><b>${correct?'回答正确':'回答错误，正确答案为 '+ 'ABCD'[q.answer]}</b><p>${q.why}</p></div>`:''}
 <div class="actions"><button class="primary" data-do="${a.checked?'next':'check'}" ${a.choice===null?'disabled':''}>${a.checked?(last?'查看结果':'下一题'):'核对答案'}</button></div></section></div>`;
}
function results(){
 const r=report;
 return `<div class="narrow"><div class="title"><h1>练习结果</h1>${button('home','返回概览','soft')}</div>
 <section class="card result"><p>${escapeText(r.name)}</p><h2>答对 ${r.score} / ${r.ids.length} 题</h2>
 ${button('again','再练一次')} ${state.wrong.length?button('wrong','查看错题本','soft'):''}</section>
 <h2 class="analysisTitle">逐题解析</h2>${r.ids.map((id,i)=>{
 const q=bank[id],c=r.answers[i];
 return `<section class="card review"><strong>${i+1}. ${q.prompt}</strong><p class="${q.answer===c?'good':'miss'}">你的答案为 ${q.choices[c]} · ${q.answer===c?'正确':'正确答案为 '+q.choices[q.answer]}</p><p>${q.why}</p></section>`;
 }).join('')}</div>`;
}
function render(dest=page,focus=true){
 page=dest;
 document.title=(labels[page]|| (page==='quiz'?'答题':'练习结果'))+' · ExamHelper';
 document.querySelector('nav').innerHTML=Object.entries(labels).map(([id,label])=>`<button data-do="${id}" ${page===id?'aria-current="page"':''}>${icon(id,18)}${label}</button>`).join('');
 main.innerHTML=(warning?`<p role="alert">${warning}</p>`:'')+(page==='home'?dashboard():page==='quiz'?quiz():page==='result'?results():listPage());
 if(focus){main.focus({preventScroll:true});window.scrollTo(0,0);}
}
function modal(title,body,actions){
 dialog.innerHTML=`<h2 id="dialog-title">${title}</h2><p>${body}</p><div class="actions">${actions}</div>`;
 dialog.showModal();
}
function begin(name,ids){
 if(state.active){
  modal('还有未完成的练习','继续上次练习，或放弃未完成的进度并开始新练习。已核对的题目仍会计入统计。',button('cancel','取消','soft')+button('replace','开始新练习','soft')+button('resume','继续练习'));
  pending={name,ids};
  return;
 }
 if(start(state,name,ids)){save();render('quiz');}
}
let pending;
document.querySelector('.help').innerHTML=icon('help',23);
document.addEventListener('click',event=>{
 const target=event.target.closest('button[data-do]');
 if(!target||target.disabled) return;
 const [action,arg]=target.dataset.do.split(':');
 if(dialog.open) dialog.close();
 if(labels[action]) return render(action);
 switch(action){
 case 'help':return modal('使用帮助','从每日练习或题库开始，选好答案后点击「核对答案」。错题会自动加入错题本，答对后移出。记录仅保存在本浏览器，最多保留最近 100 组练习。题目和解析为内置示例。',button('cancel','知道了'));
 case 'daily':return begin('每日练习',daily());
 case 'set':{const s=bySubject(arg);return begin(s.name+' · '+s.topic,s.rows.map((_,i)=>s.id+i));}
 case 'retry':return begin('错题重练',[...state.wrong]);
 case 'one':return begin('错题重练',[arg]);
 case 'again':return begin(report.name,report.ids);
 case 'replace':state.active=null;return begin(pending.name,pending.ids);
 case 'resume':return render('quiz');
 case 'choose':
  if(state.active.checked) return;
  state.active.choice=Number(arg);save();render('quiz',false);
  main.querySelector('[aria-pressed="true"]').focus({preventScroll:true});return;
 case 'check':
  if(!check(state)) return;
  save();render('quiz',false);main.querySelector('[data-do="next"]').focus();return;
 case 'next':
  report=next(state);save();return render(report?'result':'quiz');
 case 'report':report=state.history[Number(arg)];return render('result');
 case 'dailyResult':report=state.history.find(r=>r.name==='每日练习'&&dateKey(new Date(r.at))===dateKey());return render('result');
 }
});
render(state.active?'quiz':'home');

