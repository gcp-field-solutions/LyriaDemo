/* Shared task contract: states below are the only persisted generation states.
 * Only submit() creates a paid interaction. Recovery and polling only use GET.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LyriaTaskStore = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const KEY = 'lyria-tasks-v1', LEGACY = 'lyria4-demo-v1', TTL = 86400000;
  const labels = Object.freeze({submitting:'正在提交',queued:'云端排队中',generating:'云端生成中',finalizing:'正在获取音频',completed:'已完成',failed:'生成失败',paused:'已停止等待',unknown:'状态待确认',interrupted:'连接已中断',expired:'任务入口已过期',dismissed:'已移除记录'});
  const live = new Set(['submitting','queued','generating','finalizing']);
  const terminal = new Set(['completed','failed','expired','dismissed','interrupted']);
  const blocking = new Set([...live,'paused','unknown']);
  function create(options) {
    const {storage, fetch: request, now = Date.now, setTimeout: later = setTimeout, clearTimeout: cancel = clearTimeout, interval = 4000, session = 'page', makeId = () => globalThis.crypto.randomUUID()} = options;
    const rows = new Map(), listeners = new Set(), timers = new Map(), epochs = new Map(), inFlight = new Set(), watchStarted = new Map();
    let disposed = false, storageAvailable = true;
    function read(key) { try { return JSON.parse(storage.getItem(key) || 'null'); } catch (_) { return null; } }
    function merge() {
      const saved = read(KEY);
      if (!Array.isArray(saved)) return false;
      let changed=false;
      for (const task of saved) {
        if (!task || !task.id || !labels[task.status]) continue;
        if (!rows.has(task.id) || task.updatedAt > rows.get(task.id).updatedAt) {rows.set(task.id, task);changed=true;}
      }
      return changed;
    }
    function notify(){for(const listener of listeners)listener(list());}
    function list() { return [...rows.values()].filter(t => t.status !== 'dismissed').sort((a,b) => b.startedAt-a.startedAt); }
    function legacySave() {
      const old = read(LEGACY) || {};
      const completed = list().filter(t=>t.engine==='lyria4' && t.status==='completed' && t.result);
      const versions = completed.reverse().map(t=>({...t.result,ticket:t.ticket,prompt:t.summary,createdAt:t.startedAt})).slice(-12);
      const pending = list().find(t=>t.engine==='lyria4' && t.ticket && blocking.has(t.status));
      storage.setItem(LEGACY,JSON.stringify({...old,pending:pending?.ticket || '',versions}));
    }
    function emit() {
      if (disposed) return;
      merge();
      try {
        const keep = [...rows.values()].sort((a,b)=>b.startedAt-a.startedAt);
        // Never evict a task that can still be queried or is being submitted.
        const retained = keep.filter((t,i)=>i<36 || blocking.has(t.status));
        const kept=new Set(retained.map(t=>t.id));for(const id of rows.keys())if(!kept.has(id))rows.delete(id);
        storage.setItem(KEY,JSON.stringify(retained)); legacySave(); storageAvailable = options.persistent!==false;
      } catch (_) { storageAvailable = false; }
      notify();
    }
    function get(id) { return rows.get(id); }
    function stopTimer(id) { if(timers.has(id)) cancel(timers.get(id)); timers.delete(id); epochs.set(id,(epochs.get(id)||0)+1); }
    function patch(id, changes, force = false) {
      merge(); const old = get(id); if(!old) return;
      if(!force && terminal.has(old.status) && changes.status && changes.status!==old.status) return old;
      const time = Math.max(now(), old.updatedAt+1);
      if(changes.status && changes.status!==old.status && terminal.has(changes.status)) changes={...changes,endedAt:now()};
      const task = {...old,...changes,updatedAt:time};
      if(changes.status && changes.status!==old.status && terminal.has(changes.status)) task.seen=false;
      rows.set(id,task); emit(); return task;
    }
    function add(info) {
      const time=now(), task={id:makeId(),startedAt:time,updatedAt:time,expiresAt:time+TTL,status:'submitting',seen:false,owner:session,...info};
      rows.set(task.id,task); emit(); return task;
    }
    function activeLyria4() { return list().find(t=>t.engine==='lyria4' && blocking.has(t.status)); }
    function markRead(id) { if(id) patch(id,{seen:true}); else for(const t of list()) if(!t.seen) patch(t.id,{seen:true}); }
    function pause(id) {
      const task=get(id); if(!task?.ticket || !live.has(task.status)) return;
      stopTimer(id); patch(id,{status:'paused',message:'已停止本浏览器等待；云端任务可能仍在生成。可恢复查询，不会重新生成。'});
    }
    function forget(id) {
      const task=get(id); if(!task || live.has(task.status)) return;
      stopTimer(id);
      if(terminal.has(task.status)) patch(id,{hidden:true,seen:true});
      else patch(id,{status:'dismissed',message:'已移除任务入口；云端任务不会因此取消。'});
    }
    function expire(id) { stopTimer(id); patch(id,{status:'expired',message:'本浏览器的 24 小时任务入口已过期，无法继续查询或下载。',ticket:null,result:null},true); }
    async function json(url, init) {
      const response=await request(url,init); let data;
      try { data=await response.json(); } catch (_) { const error=Error('服务响应无法读取，请检查登录或连接。');error.status=response.status;throw error; }
      if(!response.ok) { const error=Error(typeof data.detail==='string'?data.detail:`请求失败 (${response.status})`);error.status=response.status;throw error; }
      return data;
    }
    function schedule(id, delay=interval) {
      if(disposed || timers.has(id)) return;
      timers.set(id,later(()=>{timers.delete(id);void poll(id);},delay));
    }
    async function poll(id) {
      const task=get(id);
      if(disposed || !task?.ticket || !live.has(task.status) || inFlight.has(id)) return;
      if(now()>=task.expiresAt) {expire(id);return;}
      if(!watchStarted.has(id)) watchStarted.set(id,now());
      if(now()-watchStarted.get(id)>=20*60*1000) {patch(id,{status:'unknown',message:'连续查询已超过 20 分钟，已暂停等待。可稍后恢复查询同一任务，不会重新生成。'});return;}
      const epoch=epochs.get(id)||0; inFlight.add(id);
      try {
        const data=await json('/api/lyria4/jobs/'+encodeURIComponent(task.ticket),globalThis.AbortSignal?.timeout?{signal:globalThis.AbortSignal.timeout(90000)}:undefined);
        if(merge())notify();
        if(disposed || epoch!==(epochs.get(id)||0) || !live.has(get(id)?.status)) return;
        if(data.status==='completed' && data.audio_url) {
          patch(id,{status:'completed',message:'音乐已完成，可试听、下载或接着修改。',lastCheckedAt:now(),result:{audio_url:data.audio_url,format:data.format||task.format||'mp3',text:data.text||'',bytes:data.bytes||0}});
        } else if(['failed','cancelled','incomplete'].includes(data.status)) {
          patch(id,{status:'failed',message:data.message||'云端生成未完成，请调整输入后重新提交。',lastCheckedAt:now()});
        } else {
          const status=data.phase==='finalizing'||data.status==='completed'?'finalizing':data.status==='queued'?'queued':'generating';
          patch(id,{status,message:data.message||(status==='finalizing'?'歌曲结构已返回，正在等待最终音频。':'云端正在作曲，通常需一至数分钟。'),lastCheckedAt:now()});
        }
      } catch(error) {
        if(merge())notify();
        if(disposed || epoch!==(epochs.get(id)||0) || !live.has(get(id)?.status)) return;
        if([404,410].includes(error.status) || (error.status===403 && /任务凭证/.test(error.message))) patch(id,{status:'expired',message:error.message,lastCheckedAt:now()});
        else patch(id,{status:'unknown',message:error.message+' 任务状态待确认；请恢复查询同一任务，不要重复生成。',lastCheckedAt:now()});
      } finally {
        inFlight.delete(id);
        if(!disposed && live.has(get(id)?.status)) schedule(id);
      }
    }
    function resume(id) {
      const task=get(id); if(!task?.ticket || !['paused','unknown'].includes(task.status)) return;
      stopTimer(id);watchStarted.set(id,now());patch(id,{status:'generating',message:'正在恢复查询同一个云端任务，不会重新生成。'});schedule(id,0);
    }
    async function submit(body, context = {}) {
      merge(); if(activeLyria4()) throw Error('已有未结束或待确认的任务，请先查看消息盒子。');
      const title={new:'文字创作',style:'器乐风格参考',arrange:'重新编曲',edit:'版本编辑'}[body.mode]||'文字创作';
      const task=add({engine:'lyria4',workspaceId:context.workspaceId,label:'Lyria 4 · '+title,summary:body.prompt.trim().slice(0,160),format:body.format,message:'正在提交音乐任务，请等待服务器返回任务凭证。'});
      try {
        const data=await json('/api/lyria4/jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        if(!data.ticket) throw Error('服务器未返回任务凭证。');
        patch(task.id,{ticket:data.ticket,status:data.status==='queued'?'queued':'generating',message:'任务已受理，正在查询云端生成状态。'});
        schedule(task.id,0);
      } catch(error) {
        const status=error.status && error.status<500?'failed':'unknown';
        patch(task.id,{status,message:error.message+(status==='unknown'?' 提交结果尚未确认，云端任务可能已创建；请勿连续重复生成。':'')});
      }
      return get(task.id);
    }
    function recover() {
      const changed=merge();
      for(const task of list()) {
        if(!live.has(task.status) && (timers.has(task.id)||inFlight.has(task.id)))stopTimer(task.id);
        if(task.status==='expired') continue;
        if(now()>=task.expiresAt) {expire(task.id);continue;}
        if(task.engine==='lyria4' && task.ticket && live.has(task.status)) schedule(task.id,0);
        else if(task.engine==='lyria4' && task.status==='submitting' && task.owner!==session) patch(task.id,{status:'unknown',message:'上次提交未取得任务凭证，结果待确认。请先检查原页面，不要重复生成。'});
      }
      // Storage events must update every view, without writing storage again.
      if(changed)notify();
    }
    function leave() {
      for(const task of list()) {
        if(task.owner!==session || !live.has(task.status)) continue;
        if(task.engine!=='lyria4') patch(task.id,{status:'interrupted',message:'页面连接已断开；Cloud 工作台不支持刷新后恢复这次生成。云端请求仍可能计费。'});
        else if(!task.ticket) patch(task.id,{status:'unknown',message:'提交时离开了页面，尚未取得任务凭证；云端可能已创建任务，请勿重复生成。'});
      }
    }
    function dispose() { disposed=true;for(const id of timers.keys()) stopTimer(id);listeners.clear(); }
    function migratedExpiry(ticket) {
      // Display hint only. Authorization is always checked by the backend.
      try {
        const payload=String(ticket).split('.')[0].replace(/-/g,'+').replace(/_/g,'/');
        const expiry=JSON.parse(globalThis.atob(payload)).exp*1000;
        if(Number.isFinite(expiry))return Math.min(expiry,now()+TTL);
      } catch (_) {}
      return now()+TTL;
    }
    merge();
    if(!rows.size) {
      const old=read(LEGACY)||{};
      for(const v of Array.isArray(old.versions)?old.versions:[]) {
        if(!v.ticket || !v.audio_url) continue;
        const expiresAt=migratedExpiry(v.ticket);
        add({engine:'lyria4',label:'Lyria 4 · 历史版本',expiresAt,summary:String(v.prompt||'历史音乐').slice(0,160),ticket:v.ticket,status:'completed',seen:true,startedAt:v.createdAt||now(),result:{audio_url:v.audio_url,format:v.format||'mp3',text:v.text||'',bytes:v.bytes||0}});
      }
      if(old.pending && !list().some(t=>t.ticket===old.pending)) {
        let summary='恢复的音乐任务';try {summary=JSON.parse(storage.getItem('lyria4-pending-label'))||summary;}catch(_){}
        add({engine:'lyria4',label:'Lyria 4 · 待恢复任务',summary:String(summary).slice(0,160),ticket:old.pending,expiresAt:migratedExpiry(old.pending),status:'generating',message:'已找到上次任务，正在恢复查询。'});
      }
    }
    return {get,list,add,patch,submit:(body,context)=>options.withSubmitLock?options.withSubmitLock(()=>submit(body,context)):submit(body,context),pause,resume,forget,markRead,recover,leave,dispose,activeLyria4,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},get storageAvailable(){return storageAvailable;},session};
  }
  function createWorkspaceSession({storage, makeId = () => globalThis.crypto.randomUUID()}) {
    const key='lyria4-current-test-v1';let value;
    try{value=JSON.parse(storage.getItem(key)||'null');}catch(_){}
    if(!value || typeof value.id!=='string' || !Array.isArray(value.openedIds))value={id:makeId(),openedIds:[]};
    function save(){try{storage.setItem(key,JSON.stringify(value));}catch(_){}return value.id;}
    save();
    return {get id(){return value.id;},newTest(){value={id:makeId(),openedIds:[]};return save();},
      open(task){if(task.workspaceId){if(task.workspaceId!==value.id)value={id:task.workspaceId,openedIds:[]};}
        else if(!value.openedIds.includes(task.id))value={id:makeId(),openedIds:[task.id]};save();},
      contains(task){return !!task && task.engine==='lyria4' && (task.workspaceId===value.id || value.openedIds.includes(task.id));}};
  }
  return {create,createWorkspaceSession,labels,live,terminal,blocking,KEY};
});
