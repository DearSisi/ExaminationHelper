// Minimal UI bindings used only by the isolated account panel.
const $=s=>document.querySelector(s);
const dialog=$('dialog');
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pagesOrigin='https://passmyexam.github.io';
let currentId=null,deliver=null;
function notify(action,extra={}){
  if(window.parent!==window)window.parent.postMessage({action,id:currentId,...extra},pagesOrigin);
}
function size(){notify('size',{height:dialog.scrollHeight});}
function show(title,html){
  $('#dialogTitle').textContent=title;
  $('#body').innerHTML=html;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  requestAnimationFrame(size);
}
function say(text){
  $('#live').textContent=text;
  setTimeout(()=>$('#live').textContent='',2500);
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-act="close"]'))dialog.close();
});
dialog.addEventListener('close',()=>{
  $('#body').replaceChildren();
  deliver=null;
  notify('close');
  currentId=null;
});
new ResizeObserver(size).observe(dialog);
window.addEventListener('message',e=>{
  if(e.origin!==pagesOrigin||e.source!==window.parent||!e.data)return;
  const {action,id,kind}=e.data;
  if(action==='dismiss'){if(dialog.open)dialog.close();return;}
  if(!id)return;
  if(action==='payload'){
    if(currentId===id&&deliver){deliver(e.data.payload);deliver=null;}
    return;
  }
  document.documentElement.classList.toggle('light',e.data.light===true);
  currentId=id;
  if(action==='library')Vault.library();
  if(action==='register')Vault.login(null,true);
  if(action==='save'&&['plan','review'].includes(kind)){
    Vault.save(kind,()=>new Promise(resolve=>{
      deliver=resolve;
      notify('confirmed');
    }));
  }
});
window.addEventListener('DOMContentLoaded',()=>notify('ready'));
