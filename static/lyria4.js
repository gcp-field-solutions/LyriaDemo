'use strict';
const $ = id => document.getElementById(id);
let running = false, epoch = 0, pending = '', configured = false, versions = [];
const storageKey = 'lyria4-demo-v1';
try { const saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); pending = saved.pending || ''; versions = (saved.versions || []).slice(-12); } catch (_) {}
const save = () => { try { localStorage.setItem(storageKey, JSON.stringify({pending, versions})); } catch (_) {} };
function state(message, error = false) { $('status').textContent = message; $('status').classList.toggle('error', error); }
function controls() { $('generate').disabled = !configured || running || !!pending; $('pause').disabled = !running || !pending; $('resume').disabled = running || !pending; $('forget').disabled = running || !pending; if(pending) $('task-controls').open=true; }
function modeChanged() { const m = $('mode').value; $('reference-box').hidden = !['style', 'arrange'].includes(m); $('previous-box').hidden = m !== 'edit'; $('mode-hint').textContent={new:'描述风格、情绪与配器；也可以指定歌词和大致时长。', style:'借鉴参考的音色与氛围，创作一首新曲；不保证复刻旋律。', arrange:'为纯器乐参考重新编曲，尽量保留原有时间结构。', edit:'先选择已完成版本，再描述本轮要改的部分；每轮只做一个声部操作。'}[m]; }
$('mode').onchange = modeChanged;
$('recipe').onchange = () => { if ($('recipe').value) $('prompt').value = $('recipe').value; };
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
function render() {
  $('results').replaceChildren(); $('previous').replaceChildren(new Option('选择已完成版本',''));
  if(!versions.length){const p=document.createElement('p');p.className='empty';p.textContent='第一版完成后，在这里试听、下载，或选择「接着修改」。';$('results').append(p);}
  versions.forEach((v, i) => {
    $('previous').add(new Option(`版本 ${i+1} · ${v.prompt.slice(0,35)}`,v.ticket));
    const a=document.createElement('article');a.className='version'; const h=document.createElement('h3');h.textContent=`版本 ${i+1} · ${v.format.toUpperCase()}`;
    const prompt=document.createElement('p');prompt.className='prompt';prompt.textContent=v.prompt;
    const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=v.audio_url;audio.onerror=()=>state('音频暂不可用：请检查登录状态，或凭证是否已超过 24 小时。',true);
    const link=document.createElement('a');link.textContent='下载音乐';link.href=v.audio_url+'?download=true';link.download=`lyria4-v${i+1}.${v.format}`;
    const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='接着修改';edit.onclick=()=>{$('mode').value='edit';modeChanged();$('previous').value=v.ticket;$('instrumental').checked=false;$('lyrics').value='';$('prompt').value='';$('prompt').focus();};
    const row=document.createElement('div');row.className='button-row';row.append(link,edit);a.append(h,prompt,audio,row);
    if(v.text){const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('pre');s.textContent='歌曲结构与歌词';p.textContent=v.text;d.append(s,p);a.append(d);}
    $('results').prepend(a);
  });
}
async function poll() {
  const run=++epoch, started=Date.now();running=true;controls();state('云端正在作曲…通常需一至数分钟。');
  try { while(pending && epoch===run) {
    const ticket=pending, d=await json('/api/lyria4/jobs/'+encodeURIComponent(ticket)); if(epoch!==run)return;
    if(d.status==='completed') {
      let prompt='恢复的生成任务';try{prompt=JSON.parse(localStorage.getItem('lyria4-pending-label')||'null')||prompt;}catch(_){}
      if(!versions.some(v=>v.ticket===ticket))versions.push({...d,ticket,prompt});versions=versions.slice(-12);pending='';save();render();state('这一版已完成，可试听、下载或接着修改。');break;
    }
    if(['failed','cancelled','incomplete'].includes(d.status)){pending='';save();throw Error(d.message||'生成未完成，请调整输入后再试。');}
    if(Date.now()-started>20*60*1000)throw Error('等待已超过 20 分钟，请稍后恢复查询。');
    await new Promise(resolve=>setTimeout(resolve,4000));
  }} catch(e) {if(epoch===run)state(e.message+' 可恢复查询；不会自动重试生成。',true);} finally {if(epoch===run){running=false;controls();}}
}
$('preview').onclick=async()=>{try{const d=await post('/api/lyria4/preview',await payload());$('payload').textContent=JSON.stringify(d,null,2);$('payload').parentElement.open=true;}catch(e){state(e.message,true);}};
$('form').onsubmit=async e=>{e.preventDefault();if(running||pending)return;running=true;controls();state('正在提交音乐任务…');try{const r=await payload();try{localStorage.setItem('lyria4-pending-label',JSON.stringify(r.prompt));}catch(_){}const d=await post('/api/lyria4/jobs',r);pending=d.ticket;save();await poll();}catch(e){running=false;controls();state(e.message,true);}};
$('pause').onclick=()=>{++epoch;running=false;controls();state('已停止等待。云端任务仍继续，可恢复查询；请勿重复生成。');};
$('resume').onclick=()=>poll();
$('forget').onclick=()=>{if(running)return;pending='';save();controls();state('已放弃追踪。云端任务不因此取消，重新生成会另行计费。');};
modeChanged();render();controls();json('/api/lyria4/config').then(d=>{configured=d.configured;state(configured?(pending?'检测到未完成任务，点「恢复查询」继续。':'已就绪，预览请求免费；点击生成开始作曲。'):'服务端尚未配置付费层密钥。');controls();}).catch(e=>state(e.message,true));
