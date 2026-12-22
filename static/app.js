'use strict';
const GLOBAL = new Set(['guide-content','source-content','source-links','show-guide','show-readme','model-rules','compare-models','compare-methods','compare-api','compare-why','compare-fit','session-limits','feature-value','api-out-of-demo','workspaces']);
let catalog, active='clip', busy=false, controller, objectUrl=null, savedConfig=null, streamTaskId='';
const primed=new Set();
const outputUrls=new Map();
const pageImages=new Map();
const $ = id => {
  if(GLOBAL.has(id)) return document.getElementById(id);
  const page=document.getElementById('page-'+active);
  if(page){const el=page.querySelector(`[data-id="${id}"]`); if(el) return el;}
  return document.getElementById(id);
};
function workspace(id){return (catalog.workspaces||[]).find(item=>item.id===id)||catalog.workspaces[0];}
function has(feature, spec){return ((spec||workspace(active)).features||[]).includes(feature);}
function val(id, fallback=''){const el=$(id); return el?el.value:fallback;}
function isOn(id){const el=$(id); return !!(el&&el.checked);}
function options(select,entries){if(!select)return; select.replaceChildren(); entries.forEach(([value,label])=>select.add(new Option(label,value)));}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function featureNote(id){
  const b=(catalog&&catalog.feature_blurbs||{})[id];
  if(!b) return '';
  return `<details class="feature-note"><summary>使用说明与适用边界</summary><p><strong>开了会怎样</strong> ${escapeHtml(b.effect)}</p><p><strong>业务价值</strong> ${escapeHtml(b.value)}</p><p class="caution"><strong>不要用来</strong> ${escapeHtml(b.caution)}</p></details>`;
}
function featureBlock(id, controlHtml){
  return `<div class="feature-block">${controlHtml}${featureNote(id)}</div>`;
}
function report(state, summary, detail=''){
  const box=$('log-box'); if(!box) return;
  box.className='log-box '+state;
  $('log-state').textContent={idle:'待命',loading:'进行中',ok:'成功',error:'失败'}[state]||state;
  $('log-summary').textContent=summary;
  $('log-spinner').hidden=state!=='loading';
  const pre=$('log-detail');
  if(detail){pre.hidden=false;pre.textContent=detail;}else{pre.hidden=true;pre.textContent='';}
  if(state!=='idle') box.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function fail(error, fallback){
  const summary=error&&error.name==='AbortError'?'已停止。已提交的请求仍可能计费。':((error&&error.message)||fallback||'操作失败');
  report('error', summary, error&&error.detail||'');
}
function currentImages(){return pageImages.get(active)||[];}
function setImages(list){pageImages.set(active, list); renderImageThumbs();}
function renderImageThumbs(){
  const root=$('image-thumbs'); if(!root) return;
  const list=currentImages();
  root.replaceChildren();
  list.forEach((item,index)=>{
    const fig=document.createElement('figure');
    const img=document.createElement('img'); img.src=`data:${item.mime_type};base64,${item.data}`; img.alt='参考图';
    const btn=document.createElement('button'); btn.type='button'; btn.className='text-button'; btn.textContent='去掉';
    btn.onclick=()=>setImages(list.filter((_,i)=>i!==index));
    fig.append(img, btn); root.append(fig);
  });
  const status=$('image-status');
  if(status) status.textContent=list.length?`已选 ${list.length} 张，会和文字一起发给模型。`:'还没有选图。点「看图」样例后也要在这里上传。';
}
function config(){
  const spec=workspace(active);
  return {
    engine: spec.id,
    model: val('model', spec.model),
    prompt: val('prompt'),
    lyrics: has('lyrics')?val('lyrics'):'',
    instrumental: has('instrumental')&&isOn('instrumental'),
    negative_prompt: has('negative')?val('negative_prompt'):'',
    seed: has('seed')?val('seed'):'',
    sample_count: has('seed')?Number(val('sample_count','1'))||1:1,
    images: has('image')?currentImages():[],
  };
}
function fillModels(){
  const spec=workspace(active);
  const sel=$('model'); if(!sel) return;
  options(sel, [[spec.model, spec.model]]);
  sel.value=spec.model;
  const card=catalog.model_cards&&catalog.model_cards[spec.model];
  if($('capability')) $('capability').textContent=card||'';
}
function applySample(sample, button, quiet=false){
  if(busy) return;
  const c=sample.config||{};
  fillModels();
  if($('prompt')) $('prompt').value=c.prompt||'';
  if($('lyrics')) $('lyrics').value=c.lyrics||'';
  if($('instrumental')) $('instrumental').checked=!!c.instrumental;
  if($('negative_prompt')) $('negative_prompt').value=c.negative_prompt||'';
  if($('seed')) $('seed').value=c.seed||'';
  if($('sample_count')) $('sample_count').value=String(c.sample_count||1);
  ['lyrics','negative_prompt','seed'].forEach(id=>{
    if(c[id] && $(id)) $(id).closest('details').open=true;
  });
  setImages([]);
  if($('expected')) $('expected').textContent=sample.expected?('样例预期：'+sample.expected):'';
  if($('sample-note')) $('sample-note').textContent=sample.note||'';
  document.querySelectorAll(`#page-${active} [data-id="samples"] button`).forEach(item=>item.classList.toggle('selected',item===button));
  if(!quiet){
    const needsImage=/看图|image/i.test(sample.id||'')||/看图|上传/.test(sample.note||'');
    if(needsImage && $('image-options')) $('image-options').open=true;
    report('ok',`已导入「${sample.title}」。这是 ${workspace(active).nav} 页的样例。`,
      needsImage?'这一条要看图：请展开「添加图片参考」，上传 JPEG/PNG 后再生成。':(sample.note||''));
  }
}
function renderSamples(){
  const root=$('samples'); if(!root) return;
  root.replaceChildren();
  const mine=(catalog.samples||[]).filter(sample=>sample.engine===active);
  const groups=new Map();
  mine.forEach(sample=>{const name=sample.group||'本页样例'; if(!groups.has(name)) groups.set(name,[]); groups.get(name).push(sample);});
  groups.forEach((items,name)=>{
    const block=document.createElement('div'); block.className='sample-group';
    const heading=document.createElement('small'); heading.textContent=name; block.append(heading);
    const chips=document.createElement('div'); chips.className='examples';
    items.forEach(sample=>{
      const button=document.createElement('button'); button.type='button'; button.textContent=sample.title;
      button.onclick=()=>applySample(sample,button); chips.append(button);
    });
    block.append(chips); root.append(block);
  });
  if(!mine.length){const p=document.createElement('p'); p.className='hint'; p.textContent='这一页还没有样例。'; root.append(p); return;}
  applySample(mine[0], root.querySelector('button'), true);
}
function htmlTable(rows){
  if(!rows||!rows.length) return '';
  const head=rows[0].map(cell=>`<th>${escapeHtml(String(cell))}</th>`).join('');
  const body=rows.slice(1).map(row=>'<tr>'+row.map(cell=>`<td>${cellHtml(cell)}</td>`).join('')+'</tr>').join('');
  return `<div class="compare-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function cellHtml(value){
  return String(value).split(/(https:\/\/[^\s]+)/).map((part,i)=>i%2?`<a href="${escapeHtml(part)}" target="_blank" rel="noopener noreferrer">${escapeHtml(part)}</a>`:escapeHtml(part).replace(/\n/g,'<br>')).join('');
}
function pageIntro(spec){
  const pos=spec.positioning||{};
  const banner=pos.official?`<div class="mandate"><strong>${escapeHtml(pos.official)}</strong>${pos.this_page?`<p>${escapeHtml(pos.this_page)}</p>`:''}${pos.not_this?`<p class="not-for">${escapeHtml(pos.not_this)}</p>`:''}</div>`:'';
  const fit=(spec.fit||[]).map(item=>`<article class="fit-item"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.body)}</p></article>`).join('');
  const surface=(spec.surface||[]).map(item=>`<li>${escapeHtml(item)}</li>`).join('');
  const impact=spec.limit_impact;
  const impactBox=impact?`<div class="limit-impact"><strong>${escapeHtml(impact.title||'这一页能撑多久')}</strong>${impact.lede?`<p>${escapeHtml(impact.lede)}</p>`:''}${(impact.items||[]).map(item=>`<article><strong>${escapeHtml(item.when||'')}</strong><p>${escapeHtml(item.impact||'')}</p><p class="do">${escapeHtml(item.do||'')}</p></article>`).join('')}<p class="hint">完整选型对照见首页，Cloud 接入细节见入门指南。</p></div>`:'';
  return `<details class="page-intro"><summary>详细能力、适用场景与使用限制</summary><div class="intro-content">${banner}${impactBox}<div class="fit-row">${fit}</div>${spec.coverage?`<p class="hint coverage">${escapeHtml(spec.coverage)}</p>`:''}${spec.limit_note?`<p class="hint">${escapeHtml(spec.limit_note)}</p>`:''}${surface?`<div class="surface"><small>本页可试的 API 能力</small><ul>${surface}</ul></div>`:''}</div></details>`;
}
function pageDocs(spec){
  const docs=spec.docs||[];
  if(!docs.length) return '';
  const items=docs.map(d=>`<a class="doc-link" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(d.title)}</strong><small>${escapeHtml(d.why||'')}</small></a>`).join('');
  return `<section class="card docs-footer"><div class="card-heading"><h2>测通以后：接入你们系统</h2><span class="muted">官方文档</span></div><p class="hint">效果满意后再打开这些链接。本 Demo 不是 Google 产品；请求字段以对应页面为准。</p><div class="doc-grid">${items}</div></section>`;
}
function languageChips(spec){
  if(spec.id==='score') return '';
  const langs=catalog.vocal_languages||[];
  const buttons=langs.map(item=>`<button type="button" class="chip" data-lang="${escapeHtml(item.code)}">${escapeHtml(item.label)}</button>`).join('');
  return `<div class="lang-chips"><small>歌声语言写进提示词（不是请求字段）</small><div class="examples">${buttons}</div></div>`;
}
const workspacePresentation = {
  clip: {name:'Lyria 3 Clip', stage:'Preview', title:'先试一段 30 秒的音乐。', lead:'写下风格与情绪，或上传图片，为短广告与循环片段作曲。', facts:['约 30 秒','文字 / 图片输入','人声或器乐','MP3 · 44.1 kHz'], limit:'固定短片；不提供多轮编辑。歌声支持 8 种语言，未包含普通话。'},
  song: {name:'Lyria 3 Pro', stage:'Preview', title:'把主歌、副歌和情绪写成一首歌。', lead:'用文字或图片创作完整歌曲，在描述中指定歌词、段落与时间轴。', facts:['最长约 184 秒','文字 / 图片输入','人声或器乐','MP3 · 44.1 kHz'], limit:'生成常需一两分钟。时长由描述引导，不保证精确卡点；歌声未包含普通话。'},
  score: {name:'Lyria 2', stage:'GA', title:'为画面，写一段纯器乐。', lead:'用英文描述配器与氛围，通过排除项和种子做更有针对性的尝试。', facts:['约 32.8 秒','英文文字输入','只生成器乐','WAV · 48 kHz'], limit:'不支持人声、图片或多轮编辑。指定 seed 时，不能同时请求多条结果。'},
};
function workspaceHTML(spec){
  const ok=feature=>has(feature, spec), view=workspacePresentation[spec.id];
  const actionLabel={clip:'生成短片',song:'生成成曲',score:'生成器乐配乐'}[spec.id];
  const tabs=Object.entries(workspacePresentation).map(([id,item])=>`<a href="#${id}" data-page="${id}" ${id===spec.id?'aria-current="page"':''}>${item.name}</a>`).join('');
  return `<section class="engine-page" id="page-${spec.id}" hidden aria-label="${view.name} 工作台">
<div class="workspace-topline"><a href="#models">← 返回模型选择</a><nav class="workspace-tabs" aria-label="切换工作台"><a href="/lyria4" target="_blank" rel="noopener">Lyria 4 ↗</a>${tabs}</nav></div>
<div class="hero"><div><div class="eyebrow">${view.name.toUpperCase()} · ${view.stage.toUpperCase()}</div><h1 tabindex="-1">${view.title}</h1><p>${view.lead}</p></div></div>
<div class="workspace-facts">${view.facts.map(item=>`<span>${item}</span>`).join('')}</div>
<div class="workspace"><div class="editor-col"><section class="card">
<div class="card-heading"><h2><span class="step">01</span> 描述你的音乐</h2><span class="muted">${view.name}</span></div>
<div class="sample-panel"><div class="sample-head"><strong>从样例开始</strong><span class="muted">点击只填入描述，不会生成</span></div><div data-id="samples"></div><p data-id="sample-note" class="hint sample-note"></p></div>
<label>音乐描述<textarea data-id="prompt" rows="5" placeholder="${spec.id==='score'?'An uplifting orchestral piece with soaring strings.':'A short instrumental acoustic guitar piece.'}"></textarea></label>
<p data-id="expected" class="expected"></p>
${ok('instrumental')?`<label class="check"><input data-id="instrumental" type="checkbox"> 只要器乐</label>`:''}
${spec.id!=='score'?`<details class="language-picker"><summary>歌声语言 · 8 种可选，不含普通话</summary>${languageChips(spec)}</details>`:'<p class="hint">请使用美式英语描述；此模型只生成器乐。</p>'}
${ok('lyrics')?`<details class="feature-details"><summary>添加歌词或主题 <span>可选</span></summary>${featureBlock('lyrics', `<label>歌词或主题<textarea data-id="lyrics" rows="4" placeholder="用 [Verse] / [Chorus] 标记主歌和副歌，或只写歌曲主题。"></textarea></label>`)}</details>`:''}
${ok('image')?`<details class="feature-details" data-id="image-options"><summary>添加图片参考 <span>JPEG / PNG · 最多 10 张</span></summary><p class="hint">按画面情绪作曲。图片内联合计上限约 100 MB。</p><label class="secondary file-upload-btn">选择参考图<input data-id="image-file" type="file" accept="image/jpeg,image/png" multiple></label><div data-id="image-thumbs" class="image-thumbs"></div><p data-id="image-status" class="hint"></p>${featureNote('image')}</details>`:''}
${ok('timestamps')?`<details class="feature-details"><summary>引导歌曲结构与时间轴 <span>写入音乐描述</span></summary><p class="hint">例如 [0:00 - 0:12] 温柔前奏，[0:12 - 0:40] 主歌。按描述引导，不是精确剪辑器。</p>${featureNote('timestamps')}</details>`:''}
${ok('negative')?`<details class="feature-details"><summary>排除元素与种子设置 <span>可选</span></summary>${featureBlock('negative', `<label>不要出现<textarea data-id="negative_prompt" rows="2" placeholder="vocals, sudden changes"></textarea></label>`)}${featureBlock('seed', `<div class="grid2"><label>随机种子 seed<input data-id="seed" inputmode="numeric" placeholder="留空则随机"></label><label>结果数量<select data-id="sample_count"><option value="1">1 条</option><option value="2">2 条</option></select></label></div>`)}</details>`:''}
</section></div>
<aside><section class="card output"><div class="card-heading"><h2><span class="step">02</span> 生成与试听</h2><span data-id="status" class="muted">尚未生成</span></div>
<p class="workspace-limit">${view.limit}</p>
<button class="primary" data-id="primary" type="button"><span class="spinner" aria-hidden="true"></span><span class="btn-text">${actionLabel}</span></button>
<div class="button-row"><button class="secondary" data-id="preview" type="button">预览请求 · 不计费</button><button class="secondary" data-id="stop" type="button" disabled>停止等待</button></div>
<div class="log-box idle" data-id="log-box" role="status" aria-live="polite"><div class="log-head"><span class="spinner" data-id="log-spinner" hidden></span><strong data-id="log-state">准备开始</strong><span data-id="task-elapsed" class="muted"></span></div><p data-id="log-summary">预览不调用模型；点击生成会产生费用。</p><pre data-id="log-detail" hidden></pre></div>
<div data-id="empty-output" class="empty"><span aria-hidden="true">♪</span><p>你的音乐会出现在这里。<br>完成后可试听并下载音频。</p></div>
<div data-id="result" hidden><audio data-id="audio" controls></audio><a class="secondary" data-id="download">下载音频</a><p data-id="metrics" class="hint"></p><pre data-id="lyrics-out" hidden></pre></div>
<details class="model-detail"><summary>API 接入与服务端配置</summary><label>模型 ID<select data-id="model"></select></label><p data-id="capability" class="hint"></p><p data-id="connection" class="connection-detail">正在读取配置…</p></details>
<details data-id="request-details"><summary>查看请求预览</summary><p data-id="plan-info" class="hint"></p><pre data-id="request-preview">点击「预览请求」查看实际参数。</pre></details>
</section></aside></div>
${pageIntro(spec)}${pageDocs(spec)}</section>`;
}
function connectionText(){
  const spec=workspace(active);
  const loc=(catalog.engine_locations||{})[spec.id]||'';
  const adc=catalog.adc_configured?'ADC 已检测到':'还没有 ADC';
  const project=catalog.project_configured?'项目 ID 已填写':'请填写 GOOGLE_CLOUD_PROJECT';
  return `${spec.nav} · ${spec.model} · ${loc} · ${adc} · ${project}。预览不收费。`;
}
function setBusy(value){
  busy=value;
  const primary=$('primary'), preview=$('preview'), stop=$('stop');
  if(primary){primary.disabled=value; primary.classList.toggle('busy',value);}
  if(preview) preview.disabled=value;
  if(stop) stop.disabled=!value;
  document.querySelectorAll('[data-page]').forEach(link=>{
    if(value && ['clip','song','score'].includes(link.dataset.page) && link.dataset.page!==active) link.setAttribute('aria-disabled','true');
    else link.removeAttribute('aria-disabled');
  });
}
async function post(url, body, signal){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  if(!response.ok){
    let detail='';
    try{const data=await response.json(); detail=typeof data.detail==='string'?data.detail:(data.detail&&data.detail.message)||JSON.stringify(data.detail||data);}catch{detail=await response.text();}
    const err=Error(detail||('HTTP '+response.status)); err.detail=detail; err.status=response.status; throw err;
  }
  return response;
}
async function preview(){
  if(busy) return; setBusy(true); report('loading','正在预览请求，不会调用 Lyria…');
  try{
    const p=await(await post('/api/preview',config())).json();
    if($('plan-info')) $('plan-info').textContent=`${p.api} · ${p.model} · ${p.location}。${(p.warnings||[]).join(' ')}`;
    if($('request-preview')) $('request-preview').textContent=JSON.stringify({page:active,endpoint:p.endpoint,request:p.request,prompt:p.prompt},null,2);
    if($('request-details')) $('request-details').open=true;
    report('ok','预览成功。点生成才会计费。', (p.warnings||[]).join('\n'));
  }catch(e){fail(e,'预览失败');}
  finally{setBusy(false);}
}
async function generate(){
  if(busy) return;
  const r=config();
  if(has('image') && /this image|these images|in this image/i.test(r.prompt) && !(r.images||[]).length){
    report('error','提示词里提到了画面，但还没上传参考图。','展开「添加图片参考」，点击「选择参考图」。');
    return;
  }
  controller=new AbortController();
  const task=window.lyriaTasks.add({engine:active,label:workspacePresentation[active].name+' · 生成',summary:r.prompt.slice(0,160),message:'正在提交音乐请求。'});streamTaskId=task.id;
  setBusy(true);
  report('loading', active==='song'?'正在生成成曲，可能要等一两分钟…':'正在生成…');
  if($('status')) $('status').textContent='已提交';
  if($('result')) $('result').hidden=true;
  if($('empty-output')) $('empty-output').hidden=false;
  if($('audio')) $('audio').pause();
  try{
    const response=await post('/api/generate', r, controller.signal);
    const reader=response.body.getReader(); const decoder=new TextDecoder();
    let pending='', done=false;
    function handle(line){
      if(!line.trim()) return;
      let e; try{e=JSON.parse(line);}catch{const err=Error('服务器返回无法解析的数据。'); err.detail=line.slice(0,4000); throw err;}
      if(e.type==='error'){const err=Error(e.message||'生成失败'); err.detail=e.detail||''; throw err;}
      if(e.type==='start'){window.lyriaTasks.patch(task.id,{status:'generating',message:'云端正在生成音乐；此工作台使用页面连接，请保留本页。'});report('loading',`云端正在生成音乐…`,(e.warnings||[]).join('\n'));}
      if(e.type==='done'){
        if(!e.audio) throw Error('没有收到音频。');
        done=true;
        const binary=Uint8Array.from(atob(e.audio),c=>c.charCodeAt(0));
        const blob=new Blob([binary],{type:e.mime||'audio/mpeg'});
        if(outputUrls.has(active)) URL.revokeObjectURL(outputUrls.get(active)); objectUrl=URL.createObjectURL(blob); outputUrls.set(active,objectUrl);
        if($('audio')) $('audio').src=objectUrl;
        if($('download')){
          const ext=(e.mime||'').includes('wav')?'wav':'mp3';
          $('download').href=objectUrl; $('download').download=`${active}-${Date.now()}.${ext}`;
        }
        savedConfig=Object.assign({page:active}, r);
        if($('result')) $('result').hidden=false;
        if($('empty-output')) $('empty-output').hidden=true;
        if($('status')) $('status').textContent='生成完成 · 请试听';
        const metrics=`耗时 ${e.seconds} 秒 · ${(e.bytes/1024).toFixed(1)} KB`;
        if($('metrics')) $('metrics').textContent=metrics;
        const lyrics=$('lyrics-out');
        if(lyrics){
          if(e.text){lyrics.hidden=false; lyrics.textContent=e.text;}
          else {lyrics.hidden=true; lyrics.textContent='';}
        }
        window.lyriaTasks.patch(task.id,{status:'completed',message:'音乐已完成，请返回本页试听并及时下载。'});
        report('ok','生成成功。请试听。', metrics+(e.text?'\n'+e.text.slice(0,1200):''));
      }
    }
    while(true){
      const {value,done:ended}=await reader.read();
      if(ended) break;
      pending+=decoder.decode(value,{stream:true});
      const lines=pending.split('\n'); pending=lines.pop();
      for(const line of lines) handle(line);
    }
    pending+=decoder.decode();
    if(pending.trim()) handle(pending);
    if(!done){const error=Error('连接提前结束，尚未确认生成结果；云端请求仍可能计费。');error.interrupted=true;throw error;}
  }catch(e){
    if($('result')) $('result').hidden=true;
    if($('empty-output')) $('empty-output').hidden=false;
    if($('status')) $('status').textContent=e.name==='AbortError'?'已停止':'未完成';
    const interrupted=e.name==='AbortError'||e.name==='TypeError'||e.interrupted||e.status>=500;
    window.lyriaTasks.patch(task.id,{status:interrupted?'interrupted':'failed',message:interrupted?'连接已断开或已停止等待；云端请求仍可能计费。此 Cloud 工作台无法恢复同一次生成。':(e.message||'生成失败。')});
    fail(e,'生成失败');
  }finally{streamTaskId='';setBusy(false);}
}
function stopAll(){
  if(controller) controller.abort();
}
function bindWorkspace(root, spec){
  const click=(id, fn)=>{const el=root.querySelector(`[data-id="${id}"]`); if(el) el.addEventListener('click', fn);};
  click('primary', generate);
  click('preview', preview);
  click('stop', stopAll);
  root.querySelectorAll('[data-lang]').forEach(btn=>{
    btn.onclick=()=>{
      const box=root.querySelector('[data-id="prompt"]');
      if(!box) return;
      const phrase=` singing in ${btn.textContent}.`;
      if(!box.value.includes(phrase.trim())) box.value=(box.value.trim()+' '+phrase).trim();
      const instrumental=root.querySelector('[data-id="instrumental"]'); if(instrumental) instrumental.checked=false;
    };
  });
  const file=root.querySelector('[data-id="image-file"]');
  if(file) file.onchange=async()=>{
    const MAX_IMAGES=10;
    const MAX_INLINE=100*1024*1024;
    const next=[...currentImages()];
    let total=next.reduce((n,item)=>{
      try{return n+Math.floor((item.data.length*3)/4);}catch{return n;}
    },0);
    for(const item of file.files||[]){
      if(next.length>=MAX_IMAGES){fail(Error(`最多 ${MAX_IMAGES} 张参考图（官方上限）。`),'张数超了'); break;}
      const mime=item.type==='image/jpg'?'image/jpeg':item.type;
      if(mime!=='image/jpeg'&&mime!=='image/png'){fail(Error('只要 JPEG 或 PNG。'),'图片格式'); continue;}
      if(total+item.size>MAX_INLINE){fail(Error('参考图合计超过 100 MB（Interactions 内联官方上限）。'),'体积超了'); continue;}
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader(); reader.onload=()=>resolve(String(reader.result).split(',')[1]||''); reader.onerror=reject; reader.readAsDataURL(item);});
      next.push({mime_type:mime, data});
      total+=item.size;
    }
    file.value='';
    setImages(next);
  };
}
const routes=new Set(['overview','models','boundaries','clip','song','score','learn','sources']);
function page(name, focus=false){
  if(!routes.has(name)) name='overview';
  const isEngine=['clip','song','score'].includes(name);
  if(isEngine && !catalog) return;
  if(busy && isEngine && name!==active){
    location.hash=active;
    return;
  }
  const isOverview=['overview','models','boundaries'].includes(name);
  document.getElementById('overview').hidden=!isOverview;
  document.querySelectorAll('.engine-page').forEach(el=>el.hidden=el.id!=='page-'+name);
  ['learn','sources'].forEach(id=>{document.getElementById(id).hidden=name!==id;});
  document.querySelectorAll('.nav[data-page]').forEach(link=>{
    const selected=link.dataset.page===name;
    link.classList.toggle('active',selected);
    if(selected) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  });
  document.querySelectorAll('.nav-menu').forEach(menu=>menu.open=false);
  document.querySelectorAll('audio').forEach(audio=>audio.pause());
  if(isEngine){
    active=name;
    if(!primed.has(name)){
      primed.add(name);
      fillModels(); renderSamples();
      const notice=$('connection'); if(notice) notice.textContent=connectionText();
    }
    renderImageThumbs();
  }
  if(name==='learn'||name==='sources') loadReference(name);
  if(focus){
    if(name==='models'||name==='boundaries') document.getElementById(name).scrollIntoView({block:'start'});
    else {
      window.scrollTo({top:0});
      const heading=isEngine?document.querySelector('#page-'+name+' h1'):document.getElementById('main-content');
      heading?.focus({preventScroll:true});
    }
  }
}
const loadedReferences=new Set();
async function loadReference(name){
  if(loadedReferences.has(name)) return;
  loadedReferences.add(name);
  if(name==='learn'){
    try{await loadDoc('guide','guide-content');}catch(e){$('guide-content').textContent='学习指南加载失败：'+e.message;loadedReferences.delete(name);}
  }else{
    try{
      const text=await loadDoc('sources','source-content'); const seen=new Set();
      $('source-links').replaceChildren();
      for(const match of text.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g)){
        if(seen.has(match[2])) continue; seen.add(match[2]);
        const a=document.createElement('a'); a.className='source-link'; a.href=match[2]; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=match[1]+' ↗';
        const sub=document.createElement('small'); sub.textContent=new URL(match[2]).hostname; a.append(sub); $('source-links').append(a);
      }
    }catch(e){$('source-content').textContent='官方资料加载失败：'+e.message;loadedReferences.delete(name);}
  }
}
function inlineMarkdown(text){
  return escapeHtml(text)
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
}
function renderMarkdown(src){
  const lines=String(src||'').replace(/\r\n/g,'\n').split('\n');
  const out=[]; let i=0;
  while(i<lines.length){
    const line=lines[i];
    if(line.startsWith('```')){
      const buf=[]; i++; while(i<lines.length&&!lines[i].startsWith('```')) buf.push(lines[i++]); i++;
      out.push('<pre><code>'+escapeHtml(buf.join('\n'))+'</code></pre>'); continue;
    }
    if(line.startsWith('|')){
      const rows=[]; while(i<lines.length&&lines[i].startsWith('|')){if(!/^\|?\s*-+/.test(lines[i])) rows.push(lines[i]); i++;}
      out.push('<table>'+rows.map((row,index)=>{const cells=row.split('|').slice(1,-1).map(cell=>inlineMarkdown(cell.trim())); const tag=index?'td':'th'; return '<tr>'+cells.map(cell=>`<${tag}>${cell}</${tag}>`).join('')+'</tr>';}).join('')+'</table>'); continue;
    }
    if(/^---+$/.test(line.trim())){out.push('<hr>'); i++; continue;}
    const heading=line.match(/^(#{1,3})\s+(.*)$/); if(heading){out.push(`<h${heading[1].length}>${inlineMarkdown(heading[2])}</h${heading[1].length}>`); i++; continue;}
    if(/^\s*[-*]\s+/.test(line)){const items=[]; while(i<lines.length&&/^\s*[-*]\s+/.test(lines[i])){items.push('<li>'+inlineMarkdown(lines[i].replace(/^\s*[-*]\s+/,''))+'</li>'); i++;} out.push('<ul>'+items.join('')+'</ul>'); continue;}
    if(/^\s*\d+\.\s+/.test(line)){const items=[]; while(i<lines.length&&/^\s*\d+\.\s+/.test(lines[i])){items.push('<li>'+inlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/,''))+'</li>'); i++;} out.push('<ol>'+items.join('')+'</ol>'); continue;}
    if(!line.trim()){i++; continue;}
    const buf=[line]; i++; while(i<lines.length&&lines[i].trim()&&!/^(#{1,3}\s|```|\||---|[-*]\s|\d+\.\s)/.test(lines[i])) buf.push(lines[i++]);
    out.push('<p>'+inlineMarkdown(buf.join(' '))+'</p>');
  }
  return out.join('');
}
const documentLoads=new Map();
async function loadDoc(kind,target){
  const token=Symbol(); documentLoads.set(target,token);
  const response=await fetch('/api/doc/'+kind);
  if(!response.ok) throw Error('文档加载失败');
  const data=await response.json();
  if(documentLoads.get(target)===token) $(target).innerHTML=renderMarkdown(data.text);
  return data.text;
}
async function init(){
  try{
    const response=await fetch('/api/catalog');
    if(!response.ok) throw Error('工作台配置加载失败');
    catalog=await response.json();
    const host=$('workspaces');
    (catalog.workspaces||[]).forEach(spec=>{
      host.insertAdjacentHTML('beforeend', workspaceHTML(spec));
      bindWorkspace(document.getElementById('page-'+spec.id), spec);
    });
    $('model-rules').innerHTML=htmlTable(catalog.model_rules);
    $('compare-models').innerHTML=htmlTable(catalog.compare_models);
    $('compare-methods').innerHTML=htmlTable(catalog.compare_methods);
    $('compare-api').innerHTML=htmlTable(catalog.compare_api);
    $('compare-why').innerHTML=htmlTable(catalog.why_not_lyria);
    $('compare-fit').innerHTML=htmlTable(catalog.fit_guide);
    if($('session-limits')) $('session-limits').innerHTML=htmlTable(catalog.session_limits);
    if($('feature-value')) $('feature-value').innerHTML=htmlTable(catalog.feature_value);
    $('api-out-of-demo').innerHTML=htmlTable(catalog.api_out_of_demo);
    page(location.hash.slice(1)||'overview',!!location.hash);
  }catch(e){document.getElementById('startup-error').hidden=false;}
}
document.addEventListener('click',event=>{
  const destination=event.target.closest('a[href="/lyria4"]');
  if(destination && busy){destination.target='_blank';destination.rel='noopener';}
  const link=event.target.closest('a[href^="#"]');
  if(!link) return;
  const name=link.getAttribute('href').slice(1);
  if(!routes.has(name)) return;
  if(link.getAttribute('aria-disabled')==='true'){
    event.preventDefault();
    location.hash=active;
    page(active,true);
    return;
  }
  if(location.hash==='#'+name){event.preventDefault();page(name,true);}
});
window.addEventListener('hashchange',()=>{
  if(location.hash==='#main-content') return;
  page(location.hash.slice(1)||'overview',true);
});
$('show-guide').onclick=()=>loadDoc('guide','guide-content').catch(e=>{$('guide-content').textContent='文档加载失败：'+e.message;});
$('show-readme').onclick=()=>loadDoc('readme','guide-content').catch(e=>{$('guide-content').textContent='文档加载失败：'+e.message;});
window.addEventListener('lyria-task-tick',()=>{if(streamTaskId){const task=window.lyriaTasks.get(streamTaskId), el=$('task-elapsed');if(task && el)el.textContent='已等待 '+window.lyriaTaskDuration(task);}});
window.addEventListener('beforeunload',()=>{controller?.abort(); outputUrls.forEach(url=>URL.revokeObjectURL(url));});
init();
