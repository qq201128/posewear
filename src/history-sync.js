'use strict';
(() => {
  const store=window.PoseWearHistoryStore, storage=window.PoseWearAccountStorage;
  let identity=null, epoch=0, running=null, timer, status='guest', error='', count=0;
  const controllers=new Set();
  const listeners=new Set();
  const snapshot=()=>({status,error,count});
  const emit=()=>listeners.forEach(fn=>fn(snapshot()));
  function assertOwner(owner,turn) {
    if(turn!==epoch||owner!==identity||owner!==storage.owner())throw new DOMException('账号已切换','AbortError');
  }
  async function request(owner,turn,path='',options={}) {
    assertOwner(owner,turn);
    const controller=new AbortController();controllers.add(controller);
    try {
      const response=await fetch('/api/app/me/history'+path,{credentials:'same-origin',cache:'no-store',...options,signal:controller.signal});
      assertOwner(owner,turn);
      if(options.media){if(!response.ok)throw Error('生成图片下载失败');return await response.blob();}
      const body=await response.json();
      if(!response.ok||body.code!==0){const failure=Error(body.msg||'生成记录同步失败');failure.status=response.status;throw failure;}
      return body.data;
    } finally {controllers.delete(controller);}
  }
  function encode(record) {
    const form=new FormData();let index=0;
    function walk(value) {
      if(value instanceof Blob){const name='image'+index++;form.append(name,value,name);return {$pwHistoryBlob:name};}
      if(Array.isArray(value))return value.map(walk);
      if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,walk(v)]));
      return value;
    }
    const metadata=walk(record);form.set('metadata',JSON.stringify(metadata));return form;
  }
  async function decode(owner,turn,row) {
    const blobs=new Map();
    for(const media of row.media) {
      const expected='/api/app/me/history/'+row.id+'/media/'+media.name+'?revision='+row.revision;
      if(!/^image\d{1,2}$/.test(media.name)||media.url!==expected)throw Error('生成记录图片地址无效');
      blobs.set(media.name,await request(owner,turn,media.url.slice('/api/app/me/history'.length),{media:true}));
    }
    function walk(value) {
      if(value&&typeof value==='object'&&Object.hasOwn(value,'$pwHistoryBlob')){
        if(!blobs.has(value.$pwHistoryBlob))throw Error('生成记录缺少图片');
        return blobs.get(value.$pwHistoryBlob);
      }
      if(Array.isArray(value))return value.map(walk);
      if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,walk(v)]));
      return value;
    }
    const record=walk(row.metadata);
    if(record?.t!==row.t||!(record.after instanceof Blob))throw Error('生成记录格式无效');
    return record;
  }
  async function cloudRows(owner,turn) {
    const rows=[];let after='';const cursors=new Set();
    do {
      const result=await request(owner,turn,after?'?after='+encodeURIComponent(after):'');
      if(!Array.isArray(result.list))throw Error('生成记录服务返回了无效数据');
      rows.push(...result.list);after=result.next||'';
      if(after&&cursors.has(after))throw Error('生成记录分页无效');cursors.add(after);
    }while(after);
    return rows;
  }
  async function reconcile(owner,turn,rows) {
    const states=await store.states(owner),byID=new Map(states.map(s=>[s.id,s]));
    let changed=false;
    for(const row of rows) {
      assertOwner(owner,turn);
      if(!/^[a-f0-9-]{36}$/.test(row.id)||!Number.isFinite(row.t)||!Number.isSafeInteger(row.revision)||row.revision<1)throw Error('生成记录服务返回了无效数据');
      const state=byID.get(row.id);
      if(state?.pending) {
        if(row.operationId===state.operationId || (row.deleted && (state.pending==='delete'||state.revision!==row.revision))) {
          await store.acknowledge(owner,state,row);
          changed=true;
        }else if(state.revision!==row.revision) {
          // Deletion wins across devices; an explicit undo against a known
          // tombstone can still restore it using that tombstone's revision.
          await store.acknowledge(owner,{...state,operationId:''},row);
        }
        continue;
      }
      if(state?.revision===row.revision)continue;
      await store.apply(owner,row,row.deleted?null:await decode(owner,turn,row));
      changed=true;
    }
    return changed;
  }
  async function uploadPending(owner,turn) {
    const pendingStates=(await store.states(owner)).filter(s=>s.pending);
    for(const pending of pendingStates) {
      assertOwner(owner,turn);
      let row;
      if(pending.pending==='delete')row=await request(owner,turn,'/'+pending.id,{method:'DELETE',headers:{'content-type':'application/json'},
        body:JSON.stringify({revision:pending.revision,operationId:pending.operationId,t:pending.t})});
      else {
        const record=await store.record(owner,pending.t);if(!record)throw Error('待同步生成记录缺失');
        const body=encode(record);body.set('revision',pending.revision);body.set('operationId',pending.operationId);
        row=await request(owner,turn,'/'+pending.id,{method:'PUT',body});
      }
      assertOwner(owner,turn);await store.acknowledge(owner,pending,row);
    }
    return pendingStates.length>0;
  }
  async function perform(owner,turn) {
    status='syncing';error='';emit();
    try {
      await store.seed(owner);
      let changed=await reconcile(owner,turn,await cloudRows(owner,turn));
      const uploaded=await uploadPending(owner,turn);
      if(uploaded)changed=(await reconcile(owner,turn,await cloudRows(owner,turn)))||uploaded||changed;
      assertOwner(owner,turn);
      count=(await store.states(owner)).filter(s=>s.pending).length;
      status=count?'pending':'synced';emit();
      if(changed)dispatchEvent(new CustomEvent('pw:history-synced',{detail:{owner}}));
      if(count)schedule();
    }catch(failure){
      if(turn!==epoch||failure.name==='AbortError')return;
      status='error';error=failure.message;emit();
      // Errors remain visible; retry only when the network returns, the user
      // requests it, or the next visible-tab synchronization is due.
    }
  }
  function sync() {
    if(!identity||window.PoseWearAccount?.getSnapshot().status!=='ready')return Promise.resolve();
    if(running)return running;
    const turn=epoch,owner=identity;
    const promise=perform(owner,turn).finally(()=>{if(running===promise)running=null;});
    running=promise;return promise;
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(sync,300);}
  function reset(owner) {
    if(owner===identity)return;
    identity=owner;epoch++;controllers.forEach(c=>c.abort());controllers.clear();running=null;clearTimeout(timer);
    status=owner?'pending':'guest';error='';count=0;emit();
  }
  function bind(account) {
    account.subscribe(state=>{reset(state.user?.id||null);if(state.status==='ready')schedule();});
  }
  addEventListener('pw:history-local',event=>{if(event.detail.owner===identity){status='pending';emit();schedule();}});
  addEventListener('online',sync);
  addEventListener('focus',sync);
  setInterval(()=>{if(!document.hidden)sync();},60000);
  window.PoseWearHistorySync={reset,bind,sync,getSnapshot:snapshot,subscribe(fn){listeners.add(fn);fn(snapshot());return()=>listeners.delete(fn);}};
})();
