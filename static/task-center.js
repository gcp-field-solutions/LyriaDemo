'use strict';
(function () {
  let storage, persistent=true;
  try { storage=window.localStorage;storage.getItem('lyria-tasks-v1'); }
  catch (_) { persistent=false;const values=new Map();storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)}; }
  const tasks=window.lyriaTasks=LyriaTaskStore.create({storage,persistent,fetch:(...args)=>fetch(...args),session:crypto.randomUUID(),withSubmitLock:fn=>navigator.locks?navigator.locks.request('lyria4-demo-create',fn):fn()});
  const live=LyriaTaskStore.live, labels=LyriaTaskStore.labels;
  const button=document.createElement('button');button.type='button';button.className='message-button';button.id='message-button';button.setAttribute('aria-haspopup','dialog');
  const dialog=document.createElement('dialog');dialog.className='message-dialog';dialog.id='message-dialog';dialog.setAttribute('aria-labelledby','message-title');
  dialog.innerHTML='<div class="message-heading"><div><h2 id="message-title">消息盒子</h2><p>查看生成任务、进度和结果</p></div><button type="button" class="message-close" aria-label="关闭消息盒子">×</button></div><div class="message-toolbar"><span id="message-count"></span><button type="button" class="message-read">全部标记已读</button></div><div id="message-list" class="message-list"></div><p class="message-storage" id="message-storage"></p><p class="message-footnote">本浏览器保留任务入口 24 小时。关闭消息盒子不影响生成；停止等待不会取消云端任务。</p>';
  document.body.append(dialog);
  (document.querySelector('.site-header')||document.querySelector('header'))?.append(button);
  const list=dialog.querySelector('#message-list'), counter=dialog.querySelector('#message-count');
  const notice=document.createElement('span');notice.className='message-sr';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.append(notice);
  const seenStates=new Map();let opened=false;
  function duration(task) {
    if(task.label==='Lyria 4 · 历史版本' && !task.lastCheckedAt)return '未记录';
    const end=live.has(task.status)||['paused','unknown'].includes(task.status)?Date.now():(task.endedAt||task.updatedAt);
    const seconds=Math.max(0,Math.floor((end-task.startedAt)/1000));
    return seconds<60?seconds+' 秒':Math.floor(seconds/60)+' 分 '+seconds%60+' 秒';
  }
  window.lyriaTaskDuration=duration;
  function action(parent,text,fn) {const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);}
  function link(parent,text,href) {const a=document.createElement('a');a.textContent=text;a.href=href;a.onclick=()=>dialog.close();parent.append(a);}
  function render() {
    const records=tasks.list().filter(t=>!t.hidden), active=records.filter(t=>live.has(t.status)).length, unread=records.filter(t=>!t.seen).length;
    button.classList.toggle('has-active',active>0);button.classList.toggle('has-unread',unread>0);
    button.replaceChildren();const icon=document.createElement('span');icon.className='message-icon';icon.setAttribute('aria-hidden','true');icon.textContent='◷';
    const text=document.createElement('span');text.textContent=active?`消息 · ${active} 项进行中`:'消息';button.append(icon,text);
    if(unread) {const badge=document.createElement('b');badge.className='message-badge';badge.textContent=String(unread);button.append(badge);}
    button.setAttribute('aria-label',`消息盒子，${active} 项进行中，${unread} 条未读`);
    counter.textContent=`${records.length} 个任务 · ${unread} 条未读`;
    dialog.querySelector('.message-read').disabled=!unread;
    dialog.querySelector('#message-storage').textContent=tasks.storageAvailable?'':'浏览器存储不可用；任务只能在当前页面查看，请勿刷新或离开。';
    for(const task of records) {
      const old=seenStates.get(task.id);
      if(old && old!==task.status && ['completed','failed','unknown','expired'].includes(task.status)) notice.textContent=task.label+'，'+labels[task.status]+'。打开消息盒子查看。';
      seenStates.set(task.id,task.status);
    }
    if(!opened) return;
    const focused=document.activeElement?.dataset?.messageAction;
    list.replaceChildren();
    if(!records.length) {const p=document.createElement('p');p.className='message-empty';p.textContent='还没有生成任务。点击工作台的「生成」后，可在这里查看状态。';list.append(p);return;}
    for(const task of records) {
      const item=document.createElement('article');item.className='message-item '+task.status+(task.seen?'':' unread');
      const top=document.createElement('div');top.className='message-item-top';
      const title=document.createElement('h3');title.textContent=task.label;const status=document.createElement('strong');status.className='message-state';status.textContent=labels[task.status];top.append(title,status);
      const summary=document.createElement('p');summary.className='message-summary';summary.textContent=task.summary;
      const message=document.createElement('p');message.className='message-detail';message.textContent=task.message||'已生成的音乐可在工作台查看。';
      const meta=document.createElement('p');meta.className='message-meta';
      const date=new Date(task.startedAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
      meta.textContent=task.label==='Lyria 4 · 历史版本' && !task.lastCheckedAt?'历史版本 · ':date+' · ';const elapsed=document.createElement('span');elapsed.dataset.taskElapsed=task.id;elapsed.textContent=(live.has(task.status)?'已等待 ':'用时 ')+duration(task);meta.append(elapsed);
      const actions=document.createElement('div');actions.className='message-actions';
      if(task.engine==='lyria4') {
        if(task.status==='completed' && task.result) link(actions,'查看结果',`/lyria4#task-${task.id}`);
        else link(actions,'返回任务',`/lyria4#task-${task.id}`);
        if(task.ticket && ['paused','unknown'].includes(task.status)) action(actions,'恢复查询',()=>tasks.resume(task.id));
        if(task.ticket && live.has(task.status)) action(actions,'停止等待',()=>tasks.pause(task.id));
      } else {
        link(actions,task.status==='completed' && task.owner===tasks.session?'查看结果':'返回工作台','/#'+task.engine);
        if(task.status==='completed' && task.owner!==tasks.session) message.textContent='生成曾完成；音频仅保留在原页面，请回原页面试听或下载。刷新后的页面无法恢复临时音频。';
      }
      if(!task.seen) action(actions,'标记已读',()=>tasks.markRead(task.id));
      // Removing a live task would hide the only way to recover its result.
      if(!live.has(task.status)) action(actions,task.ticket && ['paused','unknown'].includes(task.status)?'放弃追踪':'移除记录',()=>tasks.forget(task.id));
      [...actions.children].forEach((el,i)=>el.dataset.messageAction=task.id+'-'+i);
      item.append(top,summary,message,meta,actions);list.append(item);
    }
    if(focused) list.querySelector(`[data-message-action="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
  }
  button.onclick=()=>{opened=true;render();dialog.showModal();};
  dialog.querySelector('.message-close').onclick=()=>dialog.close();
  dialog.querySelector('.message-read').onclick=()=>tasks.markRead();
  dialog.addEventListener('close',()=>{opened=false;button.focus({preventScroll:true});});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  tasks.subscribe(render);render();tasks.recover();
  window.addEventListener('storage',event=>{if(event.key===LyriaTaskStore.KEY){tasks.recover();render();}});
  window.addEventListener('focus',()=>tasks.recover());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tasks.recover();});
  window.addEventListener('pagehide',()=>{tasks.leave();tasks.dispose();});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  setInterval(()=>{if(opened)list.querySelectorAll('[data-task-elapsed]').forEach(el=>{const task=tasks.get(el.dataset.taskElapsed);if(task)el.textContent=(live.has(task.status)?'已等待 ':'用时 ')+duration(task);});window.dispatchEvent(new Event('lyria-task-tick'));},1000);
})();
