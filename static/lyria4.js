 'use strict';
const $ = id => document.getElementById(id);
const tasks = window.lyriaTasks;
let sessionStorageForTest;try{sessionStorageForTest=window.sessionStorage;}catch(_){sessionStorageForTest={getItem:()=>null,setItem:()=>{}};}
const workspace=LyriaTaskStore.createWorkspaceSession({storage:sessionStorageForTest});
let configured=false, preparing=false, selectedTaskId='', resultSignature='';
function modeChanged() {
 const mode=$('mode').value;
 $('reference-box').hidden=!['style','arrange'].includes(mode);$('previous-box').hidden=mode!=='edit';
 $('mode-hint').textContent={new:'描述风格、情绪与配器；也可以指定歌词和大致时长。',style:'借鉴参考的音色与氛围，创作一首新曲；不保证复刻旋律。',arrange:'为纯器乐参考重新编曲，尽量保留原有时间结构。',edit:'先选择已完成版本，再描述本轮要改的部分；每轮只做一个声部操作。'}[mode];
}
$('mode').onchange=modeChanged;
$('recipe').onchange=()=>{if($('recipe').value)$('prompt').value=$('recipe').value;saveDraft();};
async function json(url, options) { const r = await fetch(url, options); let d; try { d = await r.json(); } catch (_) { throw Error('服务响应无法读取，请检查登录状态后恢复查询。'); } if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : `请求失败 (${r.status})`); return d; }
const post = (url, body) => json(url, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
function duration(file) { return new Promise((resolve, reject) => { const a = new Audio(), url = URL.createObjectURL(file); const clean = () => {URL.revokeObjectURL(url); a.removeAttribute('src');}; a.onloadedmetadata = () => {const d=a.duration;clean(); Number.isFinite(d) ? resolve(d) : reject(Error('无法读取参考音频时长。'));}; a.onerror = () => {clean();reject(Error('无法读取参考音频，请换成有效 WAV / MP3。'));}; a.src=url; }); }
async function payload() {
  const mode = $('mode').value, r = {mode, prompt:$('prompt').value, lyrics:$('lyrics').value, instrumental:$('instrumental').checked, format:$('format').value};
  if (mode === 'edit') { r.previous_ticket = $('previous').value; if (!r.previous_ticket) throw Error('请先完成或选择一个已有版本。'); }
  if (['style', 'arrange'].includes(mode)) {
    const file=$('reference').files[0]; if (!file || !$('confirmed').checked) throw Error('请选择纯器乐参考，并勾选确认。');
    if (file.size > 20*1024*1024) throw Error('参考文件请控制在 20 MB 内。');
    if (!/\.(wav|mp3)$/i.test(file.name)) throw Error('参考仅支持 WAV / MP3。');
    const seconds = await duration(file); if (seconds < 3 || seconds > 307) throw Error('参考长度应为 3–307 秒。');
    r.reference = await new Promise((resolve,reject) => {const f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.onerror=()=>reject(Error('文件读取失败。'));f.readAsDataURL(file);});
    r.reference_mime = /\.wav$/i.test(file.name) ? 'audio/wav':'audio/mpeg'; r.reference_instrumental=true;
  }
  return r;
}

function saveDraft(){
 const draft={};for(const id of ['mode','prompt','lyrics','format','recipe','previous'])draft[id]=$(id).value;draft.instrumental=$('instrumental').checked;
 try{sessionStorageForTest.setItem('lyria4-draft-'+workspace.id,JSON.stringify(draft));}catch(_){}
}
function restoreDraft(){
 try{const draft=JSON.parse(sessionStorageForTest.getItem('lyria4-draft-'+workspace.id)||'null');if(!draft)return;
 for(const id of ['mode','prompt','lyrics','format','recipe','previous'])if(typeof draft[id]==='string')$(id).value=draft[id];
 if(typeof draft.instrumental==='boolean')$('instrumental').checked=draft.instrumental;modeChanged();}catch(_){}
}
$('form').addEventListener('input',saveDraft);$('form').addEventListener('change',saveDraft);
function currentTask() {
 return tasks.list().find(t=>workspace.contains(t) && LyriaTaskStore.blocking.has(t.status)) || (workspace.contains(tasks.get(selectedTaskId))?tasks.get(selectedTaskId):null) || tasks.list().find(t=>workspace.contains(t));
}
function controls() {
 const active=tasks.activeLyria4(), task=currentTask();
 $('generate').disabled=!configured || preparing || !!active;
 const busy=preparing || (active && LyriaTaskStore.live.has(active.status));
 $('generate').classList.toggle('generate-pending',!!busy);
 $('generate').replaceChildren();
 if(busy) {const spinner=document.createElement('span');spinner.className='task-pulse';spinner.setAttribute('aria-hidden','true');$('generate').append(spinner);}
 const text=document.createElement('span');text.textContent=preparing&&!active?'正在检查输入…':active?(workspace.contains(active)?LyriaTaskStore.labels[active.status]+'…':'其他测试任务未结束'):'生成这一版';$('generate').append(text);
 $('preview').disabled=preparing;$('new-test').disabled=preparing;
 $('pause').disabled=!task?.ticket || !LyriaTaskStore.live.has(task.status);
 $('resume').disabled=!task?.ticket || !['paused','unknown'].includes(task.status);
 $('forget').disabled=!task || !['paused','unknown'].includes(task.status);
}
function showProgress() {
 const task=currentTask(), box=$('generation-progress');box.hidden=!task;
 if(!task)return;
 box.dataset.state=task.status;box.dataset.active=String(LyriaTaskStore.live.has(task.status));
 $('task-stage').textContent=LyriaTaskStore.labels[task.status];$('task-message').textContent=task.message||'音乐已完成，可在下方试听。';
 const history=task.label==='Lyria 4 · 历史版本'&&!task.lastCheckedAt;
 const checking=history?'从已有版本恢复；查看或试听不会重新生成。':task.lastCheckedAt?new Date(task.lastCheckedAt).toLocaleTimeString('zh-CN'):'尚未取得查询结果';
 $('task-last-checked').textContent=(task.lastCheckedAt?'最近查询：':'')+checking+(tasks.storageAvailable?'':' · 浏览器无法保存记录，请勿刷新或离开。');
 const stage={submitting:0,queued:1,generating:1,finalizing:2,completed:3}[task.status];
 $('generation-progress').querySelectorAll('.task-steps li').forEach((li,i)=>{li.classList.toggle('reached',stage!==undefined&&i<=stage);li.classList.toggle('current',i===stage);if(i===stage)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');});
 tick();
}
function tick() {
 const task=currentTask();if(task)$('task-elapsed').textContent=task.label==='Lyria 4 · 历史版本'&&!task.lastCheckedAt?'生成耗时未记录':(LyriaTaskStore.live.has(task.status)?'已等待 ':'提交后 ')+window.lyriaTaskDuration(task);
}
function renderResults() {
 const versions=tasks.list().filter(t=>workspace.contains(t) && t.status==='completed' && t.result).sort((a,b)=>a.startedAt-b.startedAt);
 const signature=JSON.stringify(versions.map(t=>[t.id,t.result.audio_url]));if(signature===resultSignature)return;resultSignature=signature;
 const previous=$('previous').value;$('results').replaceChildren();$('previous').replaceChildren(new Option('选择已完成版本',''));
 if(!versions.length){const p=document.createElement('p');p.className='empty';p.textContent='这是一个新的测试。生成后，当前测试的版本会显示在这里；历史作品可从顶栏「消息」打开。';$('results').append(p);}
 versions.forEach((task,i)=>{
  const v=task.result;$('previous').add(new Option(`版本 ${i+1} · ${task.summary.slice(0,35)}`,task.ticket));
  const article=document.createElement('article');article.className='version';article.id='task-'+task.id;
  const heading=document.createElement('h3');heading.textContent=`版本 ${i+1} · ${v.format.toUpperCase()}`;
  const prompt=document.createElement('p');prompt.className='prompt';prompt.textContent=task.summary;
  const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=v.audio_url;
  audio.onerror=()=>{$('status').textContent='这个版本的音频暂不可用。任务凭证可能已过期，请检查登录状态。';$('status').classList.add('task-status-error');};
  const download=document.createElement('a');download.textContent='下载音乐';download.href=v.audio_url+'?download=true';download.download=`lyria4-v${i+1}.${v.format}`;
  const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='接着修改';
  edit.onclick=()=>{$('mode').value='edit';modeChanged();$('previous').value=task.ticket;$('instrumental').checked=false;$('lyrics').value='';$('prompt').value='';saveDraft();$('prompt').focus();};
  const row=document.createElement('div');row.className='button-row';row.append(download,edit);article.append(heading,prompt,audio,row);
  if(v.text){const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent='歌曲结构与歌词';pre.textContent=v.text;details.append(summary,pre);article.append(details);}
  $('results').prepend(article);
 });
 $('previous').value=previous;
}
function selectFromHash() {
 if(!location.hash.startsWith('#task-'))return;
 const id=location.hash.slice(6), task=tasks.get(id);if(!task || task.engine!=='lyria4')return;const previousWorkspace=workspace.id;workspace.open(task);selectedTaskId=id;
 if(previousWorkspace!==workspace.id){$('form').reset();modeChanged();}update();if(previousWorkspace!==workspace.id)restoreDraft();
 const target=task.status==='completed'?document.getElementById('task-'+id):$('generation-progress');target?.scrollIntoView({block:'start'});tasks.markRead(id);
}
function update(){renderResults();showProgress();controls();}
$('preview').onclick=async()=>{
 $('preview-status').classList.remove('task-status-error');$('preview-status').textContent='正在预览请求，不调用模型…';
 try {const data=await post('/api/lyria4/preview',await payload());$('payload').textContent=JSON.stringify(data,null,2);$('payload').parentElement.open=true;$('preview-status').textContent='请求预览完成，不产生生成费用。';}
 catch(error){$('preview-status').textContent=error.message;$('preview-status').classList.add('task-status-error');}
};
$('form').onsubmit=async event=>{
 event.preventDefault();if(preparing || tasks.activeLyria4())return;
 preparing=true;controls();$('status').textContent='正在检查输入并准备提交…';$('status').classList.remove('task-status-error');
 try {
  const body=await payload();const operation=tasks.submit(body,{workspaceId:workspace.id});
  // A task record is created synchronously before the paid POST is sent.
  update();$('generation-progress').scrollIntoView({block:'nearest'});
  const task=await operation;selectedTaskId=task.id;$('status').textContent='任务状态与结果会同步显示在顶栏「消息」中。';
 }catch(error){$('status').textContent=error.message;$('status').classList.add('task-status-error');}
 finally{preparing=false;update();}
};
$('pause').onclick=()=>{const task=currentTask();if(task)tasks.pause(task.id);};
$('resume').onclick=()=>{const task=currentTask();if(task)tasks.resume(task.id);};
$('forget').onclick=()=>{const task=currentTask();if(task){tasks.forget(task.id);selectedTaskId='';update();}};
$('new-test').onclick=()=>{
 if(preparing)return;
 document.querySelectorAll('audio').forEach(audio=>audio.pause());
 workspace.newTest();selectedTaskId='';resultSignature='';
 $('form').reset();$('recipe').value='';$('reference').value='';modeChanged();
 $('preview-status').textContent='';$('payload').textContent='先点「预览请求」。';$('payload').parentElement.open=false;
 document.querySelectorAll('#form details').forEach(details=>details.open=false);
 history.replaceState(null,'',location.pathname);$('status').classList.remove('task-status-error');
 $('status').textContent='已新建测试。历史任务和作品仍可从消息盒子查看。';update();
 $('prompt').focus({preventScroll:true});
};
$('open-messages').onclick=()=>document.getElementById('message-button').click();
window.addEventListener('hashchange',selectFromHash);
window.addEventListener('lyria-task-tick',tick);
tasks.subscribe(update);modeChanged();update();selectFromHash();restoreDraft();
json('/api/lyria4/config').then(data=>{configured=data.configured;$('status').textContent=configured?'已就绪。点击生成后，可在状态卡和顶栏「消息」中查看进度。':'服务端尚未配置付费层密钥。';controls();}).catch(error=>{$('status').textContent=error.message;});
