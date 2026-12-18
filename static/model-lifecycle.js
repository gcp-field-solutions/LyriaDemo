'use strict';
(() => {
  const i18n = {
    'zh-CN': {
      title:'模型状态与下架时间',back:'← 返回 Demo',checked:'官方资料核查日期：',
      scope:'GA/Preview 是发布阶段，与弃用状态分开。下架时间区分确定日期、“不早于”和未公布；未公布不代表永不下架。Cloud 与 Developer API 分别核对。此页是文档快照，不探测账号可用性，也不发起收费请求。',
      updates:'本轮核查与新能力',search:'搜索模型 / API',count:n=>`显示 ${n} 个模型入口`,
      heads:['模型 / API','发布阶段 / 当前状态','下架时间','迁移目标 / 集成状态','说明 / 官方依据'],
      active:'当前',deprecated:'已弃用 / 计划退役',retired:'已退役',reference:'资料参考',
      fixed:'确定日期',not_before:'不早于',unannounced:'官方未公布',integrated:'已接入',unintegrated:'仅资料，未接入',
      source:'官方依据',error:'无法读取生命周期快照。请刷新，或阅读仓库 docs/model-lifecycle.md。'
    },
    en: {
      title:'Model status & retirement',back:'← Back to demo',checked:'Official sources checked: ',
      scope:'GA/Preview is a launch stage, independent of deprecation. Retirement may be fixed, not before a date, or unannounced. Unannounced never means unlimited availability. Cloud and Developer API have separate lifecycles. This documentation snapshot does not probe account access or make paid requests.',
      updates:'Audit & new capabilities',search:'Search model / API',count:n=>`${n} model endpoints shown`,
      heads:['Model / API','Launch stage / status','Retirement','Migration / integration','Notes / official sources'],
      active:'Active',deprecated:'Deprecated / scheduled',retired:'Retired',reference:'Reference',
      fixed:'Fixed date',not_before:'Not before',unannounced:'Not announced',integrated:'Integrated',unintegrated:'Reference only',
      source:'Official source',error:'Could not load the snapshot. Refresh or read docs/model-lifecycle.md in the repository.'
    },
    ja: {
      title:'モデルの状態と廃止予定',back:'← Demo に戻る',checked:'公式資料の確認日：',
      scope:'GA/Preview は公開段階であり、非推奨状態とは別です。廃止日は確定・最短予定・未発表を区別します。未発表は無期限の保証ではありません。Cloud と Developer API は別のライフサイクルです。この資料はアカウントの利用可否を確認せず、課金リクエストも実行しません。',
      updates:'確認結果と新機能',search:'モデル / API を検索',count:n=>`${n} 件のモデル入口`,
      heads:['モデル / API','公開段階 / 状態','廃止予定','移行先 / 統合状態','説明 / 公式資料'],
      active:'提供中',deprecated:'非推奨 / 廃止予定',retired:'廃止済み',reference:'参考',
      fixed:'確定日',not_before:'最短予定日',unannounced:'公式発表なし',integrated:'統合済み',unintegrated:'参考のみ',
      source:'公式資料',error:'資料を読み込めません。再読み込みするか、リポジトリの docs/model-lifecycle.md を参照してください。'
    }
  };
  const query = new URLSearchParams(location.search).get('lang');
  const lang = Object.hasOwn(i18n,query) ? query : document.documentElement.lang;
  const t = i18n[lang] || i18n['zh-CN'];
  document.documentElement.lang = lang;
  const $ = id => document.getElementById(id);
  const local = value => typeof value === 'string' ? value : value?.[lang] || value?.en || '';
  function el(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
  $('title').textContent=t.title;document.title=t.title;
  $('back').textContent=t.back;$('scope').textContent=t.scope;
  $('updates-title').textContent=t.updates;$('search-label').textContent=t.search;
  t.heads.forEach(h=>$('head').append(el('th',h)));
  fetch('/static/model-lifecycle.json',{cache:'no-store'}).then(r=>{
    if(!r.ok)throw new Error('snapshot');return r.json();
  }).then(data=>{
    $('project').textContent=data.project+' · MODEL LIFECYCLE';
    $('checked').textContent=t.checked+data.checked_at;
    data.updates.forEach(item=>$('updates').append(el('li',local(item))));
    function render(){
      const query=$('search').value.trim().toLowerCase();
      const models=data.models.filter(m=>[m.id,m.api,m.stage,t[m.status],m.retirement_date,m.replacement,local(m.notes)].join(' ').toLowerCase().includes(query));
      $('models').replaceChildren();
      models.forEach(m=>{
        const tr=el('tr',''),name=el('td',m.id);name.append(el('p',m.api));tr.append(name);
        const state=el('td',''),badge=el('span',m.stage);badge.className='badge';state.append(badge);
        const status=el('p',t[m.status]);status.className='badge '+m.status;state.append(el('br',''),status);tr.append(state);
        tr.append(el('td',m.retirement_kind==='unannounced'?t.unannounced:`${t[m.retirement_kind]}\n${m.retirement_date}`));
        const migration=el('td',m.replacement || '—');migration.append(el('p',m.integrated?t.integrated:t.unintegrated));tr.append(migration);
        const notes=el('td',local(m.notes));notes.append(el('br',''));
        m.sources.forEach((url,i)=>{if(!/^https:\/\/(docs\.cloud\.google\.com|cloud\.google\.com|ai\.google\.dev|aistudio\.google\.com)\//.test(url))return;const a=el('a',t.source+' '+(i+1));a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.className='source';notes.append(a);});
        tr.append(notes);$('models').append(tr);
      });
      $('result-count').textContent=t.count(models.length);
    }
    $('search').addEventListener('input',render);render();
  }).catch(()=>{$('error').hidden=false;$('error').textContent=t.error;});
})();
