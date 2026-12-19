'use strict';
const DEFAULTS = {enabled:true, popupGuard:true, cosmetic:true, paused:[], locked:[], blocked:[]};
const DNR = chrome.declarativeNetRequest;
const IDS = ['popup-guard','cosmetic-filter','strict-navigation'];
const TYPES = ['main_frame','sub_frame','script','image','stylesheet','font','object','xmlhttprequest','ping','media','websocket','other'];
let queue = Promise.resolve();
function normalizeDomain(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw || /[\s*]/.test(raw)) throw new Error('Ugyldig domenenavn.');
  let u;
  try { u = new URL(raw.includes('://') ? raw : 'https://' + raw); } catch { throw new Error('Ugyldig domenenavn.'); }
  const host = u.hostname.replace(/\.$/,'');
  if (!/^https?:$/.test(u.protocol) || !host || !/^[a-z0-9.-]+$/.test(host) || host.includes('..') || host.startsWith('.') || (!host.includes('.') && host !== 'localhost')) throw new Error('Skriv et gyldig domene.');
  return host;
}
const clean = values => [...new Set((Array.isArray(values)?values:[]).map(normalizeDomain))].slice(0,500);
function normalized(s) { return {enabled: s.enabled !== false, popupGuard:s.popupGuard !== false, cosmetic:s.cosmetic !== false, paused:clean(s.paused),locked:clean(s.locked),blocked:clean(s.blocked)}; }
async function load() { return normalized({...DEFAULTS,...await chrome.storage.local.get(DEFAULTS)}); }
function matches(host, domains) { return domains.some(d => host === d || host.endsWith('.'+d)); }
function patterns(domains) { return domains.flatMap(d => /^\d+\.\d+\.\d+\.\d+$/.test(d) ? [`http://${d}/*`,`https://${d}/*`] : [`http://*.${d}/*`,`https://*.${d}/*`]); }
function buildDynamic(s) {
  if (!s.enabled) return [];
  const rules=[];
  if(s.blocked.length) rules.push({id:100,priority:20,action:{type:'block'},condition:{requestDomains:s.blocked,resourceTypes:TYPES}});
  if(s.locked.length) rules.push({id:101,priority:30,action:{type:'block'},condition:{initiatorDomains:s.locked,domainType:'thirdParty',resourceTypes:['main_frame']}});
  if(s.paused.length) {
    rules.push({id:102,priority:100,action:{type:'allowAllRequests'},condition:{requestDomains:s.paused,resourceTypes:['main_frame']}});
    rules.push({id:103,priority:100,action:{type:'allow'},condition:{initiatorDomains:s.paused,resourceTypes:TYPES}});
  }
  return rules;
}
async function syncScripts(s) {
  const current=await chrome.scripting.getRegisteredContentScripts();
  const wanted=[];
  const common={matches:['http://*/*','https://*/*'],...(s.paused.length?{excludeMatches:patterns(s.paused)}:{excludeMatches:[]}),runAt:'document_start',allFrames:true,persistAcrossSessions:true};
  if(s.enabled&&s.popupGuard) wanted.push({...common,id:IDS[0],js:['guard.js'],world:'MAIN',matchOriginAsFallback:true});
  if(s.enabled&&s.cosmetic) wanted.push({...common,id:IDS[1],css:['cosmetic.css'],world:'ISOLATED'});
  if(s.enabled&&s.locked.length) wanted.push({...common,id:IDS[2],matches:patterns(s.locked),js:['strict.js'],world:'MAIN',allFrames:false});
  const old=current.filter(x=>IDS.includes(x.id));
  const remove=old.filter(x=>!wanted.some(w=>w.id===x.id)).map(x=>x.id);
  if(remove.length) await chrome.scripting.unregisterContentScripts({ids:remove});
  const update=wanted.filter(w=>old.some(x=>x.id===w.id));
  if(update.length) await chrome.scripting.updateContentScripts(update);
  const add=wanted.filter(w=>!old.some(x=>x.id===w.id));
  if(add.length) await chrome.scripting.registerContentScripts(add);
}
async function apply(s) {
  const prev=await DNR.getDynamicRules();
  await DNR.updateDynamicRules({removeRuleIds:prev.map(r=>r.id),addRules:buildDynamic(s)});
  await DNR.updateEnabledRulesets(s.enabled?{enableRulesetIds:['starter']}:{disableRulesetIds:['starter']});
  await syncScripts(s);
  await chrome.action.setBadgeBackgroundColor({color:'#146b60'});
  await chrome.action.setBadgeText({text:s.enabled?'':'OFF'});
}
function serialized(task) { const p=queue.then(task); queue=p.catch(e=>console.error(e)); return p; }
async function change(patch) {
  return serialized(async()=>{
    const prev=await load(); const next=normalized({...prev,...patch});
    try { await apply(next); await chrome.storage.local.set(next); return next; }
    catch(e) { try { await apply(prev); } catch(err) { console.error(err); } throw e; }
  });
}
function initialize() { return serialized(async()=>{ const s=await load(); await apply(s); await chrome.storage.local.set(s); }); }
chrome.runtime.onInstalled.addListener(()=>initialize().catch(console.error));
chrome.runtime.onStartup.addListener(()=>initialize().catch(console.error));
// Session-only network counters. No URLs or browsing history are stored.
const counters = new Map();
DNR.onRuleMatchedDebug.addListener(({request,rule})=>{
  if (rule.ruleId===102||rule.ruleId===103||request.tabId<0) return;
  const id=request.tabId;
  const count=(counters.get(id)||0)+1;
  counters.set(id,count);
  chrome.action.setBadgeText({tabId:id,text:count>999?'999+':String(count)}).catch(()=>{});
});
chrome.tabs.onRemoved.addListener(id=>counters.delete(id));
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return false;
  (async()=>{
    if(msg.type==='get') {
      await queue;
      const state=await load();
      const scripts=await chrome.scripting.getRegisteredContentScripts();
      const rulesets=await DNR.getEnabledRulesets();
      return {state, count:counters.get(msg.tabId)||0, scripts:scripts.map(s=>s.id),rulesets};
    }
    if(msg.type==='patch') return {state:await change(msg.patch||{})};
    if(msg.type==='site') {
      const domain=normalizeDomain(msg.domain);
      if(!['paused','locked','blocked'].includes(msg.list)) throw new Error('Ukjent liste.');
      return serialized(async()=>{
        const prev=await load(); const values=prev[msg.list];
        const next=normalized({...prev,[msg.list]:msg.add?[...values,domain]:values.filter(v=>v!==domain)});
        try { await apply(next); await chrome.storage.local.set(next); return {state:next}; }
        catch(e){try{await apply(prev);}catch(err){console.error(err);}throw e;}
      });
    }
    throw new Error('Ukjent handling.');
  })().then(result=>reply({ok:true,...result}),err=>reply({ok:false,error:String(err.message||err)}));
  return true;
});
