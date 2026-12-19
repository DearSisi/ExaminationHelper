function fresh() {
  return {active:null, wrong:[], seen:[], history:[], days:{}};
}
function dateKey(date = new Date()) {
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
}
function daily(date = new Date()) {
  const offset = Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
  return Array.from({length:5},(_,i)=>{
    const s=sets[(offset+i)%sets.length];
    return s.id+((offset+Math.floor(i/sets.length))%s.rows.length);
  });
}
function start(state, name, ids) {
  if (!ids.length || state.active || ids.some(id=>!bank[id])) return false;
  state.active={name,ids:[...ids],answers:[],choice:null};
  return true;
}
function check(state, date = new Date()) {
  const a=state.active;
  if (!a || a.choice===null || a.checked) return false;
  const id=a.ids[a.answers.length], item=bank[id];
  if (!item || !Number.isInteger(a.choice) || !item.choices[a.choice]) return false;
  a.checked=true;
  if(!state.seen.includes(id)) state.seen.push(id);
  state.wrong=state.wrong.filter(k=>k!==id);
  if(a.choice!==item.answer) state.wrong.unshift(id);
  const key=dateKey(date);
  state.days[key]=(state.days[key]||0)+1;
  return true;
}
function next(state,date = new Date()) {
  const a=state.active;
  if(!a?.checked) return;
  a.answers.push(a.choice);
  a.choice=null;
  a.checked=false;
  if(a.answers.length<a.ids.length) return;
  const score=a.ids.filter((id,i)=>bank[id].answer===a.answers[i]).length;
  const result={name:a.name,ids:a.ids,answers:a.answers,score,at:date.getTime()};
  state.history=[result,...state.history].slice(0,100);
  state.active=null;
  return result;
}
function restore(raw) {
  const s=JSON.parse(raw);
  if(!s || ![s.seen,s.wrong,s.history].every(Array.isArray) || !s.days || typeof s.days!=='object') throw Error('Invalid study record');
  const validIds=ids=>Array.isArray(ids)&&ids.every(id=>Object.hasOwn(bank,id));
  if(![s.seen,s.wrong].every(validIds) || s.history.some(r=>!validIds(r.ids)||r.ids.length!==r.answers.length)) throw Error('Outdated question');
  const a=s.active;
  if(a && (!validIds(a.ids)||!Array.isArray(a.answers)||a.answers.length>=a.ids.length||
    !(a.choice===null||[0,1,2,3].includes(a.choice))||(a.checked && a.choice===null))) throw Error('Invalid session');
  return s;
}
if(typeof module !== 'undefined') module.exports={fresh,dateKey,daily,start,check,next,restore};
