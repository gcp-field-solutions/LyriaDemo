const test=require('node:test');
const assert=require('node:assert/strict');
const {create,KEY}=require('../static/task-store.js');
function setup(initial={}, fetcher) {
  const data=new Map(Object.entries(initial)), calls=[], timers=new Map();let time=1000, serial=0, timerId=0;
  const storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
  const response=(body,status=200)=>({ok:status<400,status,json:async()=>body});
  const env={storage,session:'page-a',now:()=>time,makeId:()=>`task-${++serial}`,setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id),fetch:async(url,init)=>{calls.push({url,method:init?.method||'GET'});return fetcher?fetcher(url,init,response):response({ticket:'offline-ticket',status:'in_progress'});}};
  const tasks=create(env);
  async function tick(){const next=timers.entries().next().value;if(next){timers.delete(next[0]);next[1]();await new Promise(r=>setImmediate(r));}}
  return {tasks,env,calls,timers,data,storage,response,tick,advance:ms=>time+=ms};
}
test('double click creates one paid request, stages update the same task, completion stops polling',async()=>{
  let polls=0;
  const s=setup({},(url,init,r)=>init?.method==='POST'?r({ticket:'offline-ticket',status:'queued'}):r(++polls===1?{status:'in_progress',phase:'finalizing',message:'等待最终音频'}:{status:'completed',audio_url:'/audio/existing',format:'wav'}));
  const first=s.tasks.submit({mode:'new',prompt:'jazz',format:'wav'});
  await assert.rejects(s.tasks.submit({prompt:'second'}),/已有未结束/);
  const task=await first;assert.equal(task.status,'queued');
  await s.tick();assert.equal(s.tasks.get(task.id).status,'finalizing');
  await s.tick();assert.equal(s.tasks.get(task.id).status,'completed');assert.equal(s.tasks.list().length,1);
  assert.equal(s.calls.filter(c=>c.method==='POST').length,1);assert.equal(s.timers.size,0);
  s.tasks.markRead();assert.equal(s.tasks.get(task.id).seen,true);
  s.tasks.patch(task.id,{status:'generating'});assert.equal(s.tasks.get(task.id).status,'completed');
});
test('pause and forget ignore a late response; resuming queries the same ticket',async()=>{
  let resolvePoll;
  const s=setup({},(url,init,r)=>init?.method==='POST'?r({ticket:'offline-ticket'}):new Promise(resolve=>resolvePoll=()=>resolve(r({status:'completed',audio_url:'/audio/existing'}))));
  const t=await s.tasks.submit({prompt:'jazz'});await s.tick();
  s.tasks.pause(t.id);assert.equal(s.tasks.get(t.id).status,'paused');
  resolvePoll();await new Promise(r=>setImmediate(r));assert.equal(s.tasks.get(t.id).status,'paused');
  s.tasks.resume(t.id);await s.tick();s.tasks.pause(t.id);s.tasks.forget(t.id);resolvePoll();await new Promise(r=>setImmediate(r));
  assert.equal(s.tasks.list().length,0);assert.equal(s.calls.filter(c=>c.method==='POST').length,1);
});
test('refresh and cross-page recovery issue GET only and keep failed tasks terminal',async()=>{
  const s=setup();const t=await s.tasks.submit({prompt:'jazz'});s.tasks.dispose();
  const calls=[];const recovered=create({...s.env,session:'page-b',fetch:async(url,init)=>{calls.push(init?.method||'GET');return s.response({status:'failed',message:'内容被拒绝'});}});
  recovered.recover();await s.tick();assert.equal(recovered.get(t.id).status,'failed');assert.deepEqual(calls,['GET']);
  recovered.resume(t.id);await s.tick();assert.deepEqual(calls,['GET']);
});
test('network loss retains the ticket and allows recovery, without retrying creation',async()=>{
  let disconnected=true;
  const s=setup({},(url,init,r)=>{if(init?.method==='POST')return r({ticket:'offline-ticket'});if(disconnected)throw Error('offline');return r({status:'completed',audio_url:'/audio/existing'});});
  const t=await s.tasks.submit({prompt:'jazz'});await s.tick();assert.equal(s.tasks.get(t.id).status,'unknown');assert.equal(s.timers.size,0);
  disconnected=false;s.tasks.resume(t.id);await s.tick();assert.equal(s.tasks.get(t.id).status,'completed');assert.equal(s.calls.filter(c=>c.method==='POST').length,1);
});
test('unknown submission cannot silently retry; validation failure permits a corrected request',async()=>{
  let reject=true;
  const s=setup({},(url,init,r)=>{if(reject)throw Error('connection lost');return r({ticket:'offline-ticket'});});
  const t=await s.tasks.submit({prompt:'jazz'});assert.equal(t.status,'unknown');
  await assert.rejects(s.tasks.submit({prompt:'again'}),/已有未结束/);
  s.tasks.forget(t.id);reject=false;await s.tasks.submit({prompt:'corrected'});assert.equal(s.calls.length,2);
  const validation=setup({},(u,i,r)=>r({detail:'歌词与器乐冲突'},400));
  assert.equal((await validation.tasks.submit({prompt:'jazz'})).status,'failed');assert.equal(validation.tasks.activeLyria4(),undefined);
});
test('removing a completed message preserves the version and its existing audio reference',async()=>{
  const s=setup({},(u,i,r)=>i?.method==='POST'?r({ticket:'offline-ticket'}):r({status:'completed',audio_url:'/audio/existing',format:'mp3'}));
  const t=await s.tasks.submit({prompt:'jazz'});await s.tick();const ended=s.tasks.get(t.id).endedAt;s.advance(5000);
  s.tasks.markRead(t.id);s.tasks.forget(t.id);assert.equal(s.tasks.get(t.id).status,'completed');assert.equal(s.tasks.get(t.id).hidden,true);
  assert.equal(s.tasks.get(t.id).endedAt,ended);assert.equal(JSON.parse(s.storage.getItem('lyria4-demo-v1')).versions[0].audio_url,'/audio/existing');
});
test('old pending task and versions migrate without creating a second interaction',async()=>{
  const old={pending:'old-pending',versions:[{ticket:'old-completed',audio_url:'/audio/old',format:'mp3',prompt:'old jazz'}]};
  const s=setup({'lyria4-demo-v1':JSON.stringify(old)},(u,i,r)=>r({status:'completed',audio_url:'/audio/new',format:'wav'}));
  assert.equal(s.tasks.list().length,2);s.tasks.recover();await s.tick();assert.equal(s.calls.length,1);assert.equal(s.calls[0].method,'GET');
  assert.equal(JSON.parse(s.storage.getItem('lyria4-demo-v1')).versions.length,2);
});
test('ticket expiration and leaving a streaming workspace never imply success',async()=>{
  const s=setup();const t=await s.tasks.submit({prompt:'jazz'});s.advance(86400001);await s.tick();
  assert.equal(s.tasks.get(t.id).status,'expired');assert.equal(s.tasks.get(t.id).result,null);assert.equal(s.calls.length,1);
  const cloud=s.tasks.add({engine:'clip',label:'短片',status:'generating'});s.tasks.leave();assert.equal(s.tasks.get(cloud.id).status,'interrupted');
});
test('unavailable browser storage reports that persistence could not be saved',()=>{
  const s=setup();const tasks=create({...s.env,storage:{getItem(){throw Error('blocked');},setItem(){throw Error('full');}}});
  tasks.add({engine:'clip'});assert.equal(tasks.storageAvailable,false);
});

test('a long-running lookup pauses after twenty minutes and resume starts a new lookup window',async()=>{
  const s=setup({},(u,i,r)=>i?.method==='POST'?r({ticket:'offline-ticket'}):r({status:'in_progress'}));
  const t=await s.tasks.submit({prompt:'jazz'});await s.tick();s.advance(20*60*1000);await s.tick();
  assert.equal(s.tasks.get(t.id).status,'unknown');assert.equal(s.timers.size,0);
  s.tasks.resume(t.id);await s.tick();assert.equal(s.tasks.get(t.id).status,'generating');assert.equal(s.calls.filter(c=>c.method==='POST').length,1);
});
test('an in-memory fallback never claims persistent storage is available',()=>{
  const s=setup();const tasks=create({...s.env,persistent:false});tasks.add({engine:'clip'});assert.equal(tasks.storageAvailable,false);
});

test('migration respects an old ticket expiry instead of promising that its audio is still playable',()=>{
  const expired=Buffer.from(JSON.stringify({exp:0})).toString('base64url')+'.offline-signature';
  const s=setup({'lyria4-demo-v1':JSON.stringify({versions:[{ticket:expired,audio_url:'/audio/expired',prompt:'old'}]})});
  s.tasks.recover();const t=s.tasks.list()[0];assert.equal(t.status,'expired');assert.equal(t.result,null);assert.equal(s.calls.length,0);
});

test('a fresh workspace excludes legacy history; opening one result is explicit',()=>{
 const {createWorkspaceSession}=require('../static/task-store.js');let id=0;
 const storage={getItem:()=>null,setItem(){}};
 const workspace=createWorkspaceSession({storage,makeId:()=>`workspace-${++id}`});
 const old={id:'old',engine:'lyria4',status:'completed'};
 assert.equal(workspace.contains(old),false);workspace.open(old);assert.equal(workspace.contains(old),true);
 workspace.newTest();assert.equal(workspace.contains(old),false);
});
test('new tests isolate versions without deleting tasks, and survive same-tab page changes',async()=>{
 const {createWorkspaceSession}=require('../static/task-store.js');const s=setup();let id=0;
 const workspace=createWorkspaceSession({storage:s.storage,makeId:()=>`workspace-${++id}`});
 const task=await s.tasks.submit({prompt:'jazz'},{workspaceId:workspace.id});
 assert.equal(workspace.contains(task),true);workspace.newTest();assert.equal(workspace.contains(task),false);
 assert.equal(s.tasks.get(task.id).ticket,'offline-ticket');
 const restored=createWorkspaceSession({storage:s.storage,makeId:()=>`workspace-${++id}`});assert.equal(restored.id,workspace.id);assert.equal(restored.contains(task),false);
 restored.open(task);assert.equal(restored.contains(task),true);
});

test('completion merged from another page notifies workspace subscribers without another paid request',async()=>{
 const s=setup();const task=await s.tasks.submit({prompt:'jazz'},{workspaceId:'current'});
 const other=create({...s.env,session:'other-page'});
 const updates=[];s.tasks.subscribe(rows=>updates.push(rows.find(t=>t.id===task.id).status));
 other.patch(task.id,{status:'completed',result:{audio_url:'/audio/existing',format:'mp3'}});
 s.tasks.recover();assert.equal(s.tasks.get(task.id).status,'completed');
 assert.deepEqual(updates,['completed']);assert.equal(s.calls.filter(c=>c.method==='POST').length,1);
 s.tasks.recover();assert.deepEqual(updates,['completed']);
});

test('late running response cannot leave workspace spinning after another page completed the task',async()=>{
 let finish;
 const s=setup({},(u,i,r)=>i?.method==='POST'?r({ticket:'offline-ticket'}):new Promise(resolve=>finish=()=>resolve(r({status:'in_progress'}))));
 const t=await s.tasks.submit({prompt:'jazz'});await s.tick();const updates=[];s.tasks.subscribe(rows=>updates.push(rows.find(x=>x.id===t.id).status));
 const other=create({...s.env,session:'other-page'});other.patch(t.id,{status:'completed',result:{audio_url:'/audio/existing',format:'mp3'}});
 finish();await new Promise(r=>setImmediate(r));assert.deepEqual(updates,['completed']);assert.equal(s.timers.size,0);
});
