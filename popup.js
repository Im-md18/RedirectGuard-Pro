'use strict';
const $ = id => document.getElementById(id);
let tab,host='',state;
const controls=['enabled','paused','locked','popupGuard','cosmetic'];
function msg(text,error=false){$('message').textContent=text;$('message').classList.toggle('error',error);}
async function send(data){const r=await chrome.runtime.sendMessage(data);if(!r?.ok)throw new Error(r?.error||'Tilkoblingsfeil.');return r;}
function matches(list){return list.some(d=>host===d||host.endsWith('.'+d));}
function render(){
  for(const id of ['enabled','popupGuard','cosmetic']){$(id).checked=state[id];$(id).disabled=false;}
  for(const id of ['paused','locked']){$(id).checked=!!host&&matches(state[id]);$(id).disabled=!host||!state.enabled;}
  $('locked').disabled ||= $('paused').checked;
  $('health').textContent=!state.enabled?'DEAKTIVERT':$('paused').checked?'PAUSET PÅ NETTSTEDET':'AKTIV';
  $('domain').textContent=host||'Ikke en vanlig nettside';$('reload').disabled=!host;
}
async function refresh(){const r=await send({type:'get',tabId:tab?.id});state=r.state;$('count').textContent=String(r.count);render();}
async function run(fn){for(const id of controls)$(id).disabled=true;try{await fn();await refresh();msg('Lagret. Last siden på nytt for full effekt.');}catch(e){msg(e.message,true);if(state)render();}}
for(const id of ['enabled','popupGuard','cosmetic'])$(id).addEventListener('change',()=>{const value=$(id).checked;run(()=>send({type:'patch',patch:{[id]:value}}));});
for(const id of ['paused','locked'])$(id).addEventListener('change',()=>{const add=$(id).checked;const domain=!add?state[id].filter(d=>host===d||host.endsWith('.'+d)).sort((a,b)=>a.length-b.length)[0]||host:host;run(()=>send({type:'site',list:id,domain,add}));});
$('reload').addEventListener('click',()=>chrome.tabs.reload(tab.id).then(()=>window.close()).catch(e=>msg(e.message,true)));
$('options').addEventListener('click',()=>chrome.runtime.openOptionsPage());
(async()=>{try{[tab]=await chrome.tabs.query({active:true,currentWindow:true});const u=new URL(tab?.url||'about:blank');if(/^https?:$/.test(u.protocol))host=u.hostname.toLowerCase();await refresh();}catch(e){msg(e.message,true);}})();
