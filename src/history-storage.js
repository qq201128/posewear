'use strict';
(() => {
  const storage = window.PoseWearAccountStorage;
  function uuid() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    const hex=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }
  const stateFor = (t, previous, kind) => ({...previous, t, id:previous?.id || uuid(),
    revision:previous?.revision || 0, operationId:uuid(), pending:kind});
  async function transaction(owner, mode, action) {
    const db = await storage.openHistory(owner);
    return new Promise((resolve,reject) => {
      const tx = db.transaction(owner === 'guest' ? ['h'] : ['h','historySync'],mode);
      const records = tx.objectStore('h'), states = owner === 'guest' ? null : tx.objectStore('historySync');
      let query;
      try {query = action(records,states,tx);} catch (error) {tx.abort(); reject(error); return;}
      tx.oncomplete = () => resolve(query?.result);
      tx.onerror = tx.onabort = () => reject(tx.error || Error('生成记录保存失败'));
    });
  }
  async function tx(mode, action) {
    const owner = storage.owner();
    const result = await transaction(owner,mode,(records,states) => {
      if (!states || mode === 'readonly') return action(records);
      const changed = new Map();
      let sequence=0;
      function queue(t,kind,version=++sequence) {
        const q = states.get(t);
        q.onsuccess = () => {
          const previous=changed.get(t);
          if(previous?.version>version)return;
          const state = stateFor(t,previous?.state || q.result,kind);
          changed.set(t,{state,version}); states.put(state);
        };
      }
      const proxy = new Proxy(records,{get(target,key) {
        if (key === 'put' || key === 'add') return record => {const q=target[key](record);queue(record.t,'put');return q;};
        if (key === 'delete') return t => {const q=target.delete(t);queue(t,'delete');return q;};
        if (key === 'clear') return () => {const version=++sequence,keys=target.getAllKeys();keys.onsuccess=()=>keys.result.forEach(t=>queue(t,'delete',version));return target.clear();};
        const value=target[key];return typeof value==='function'?value.bind(target):value;
      }});
      return action(proxy);
    });
    if (mode === 'readwrite') dispatchEvent(new CustomEvent('pw:history-local',{detail:{owner}}));
    return result;
  }
  const states = owner => transaction(owner,'readonly',(_,states)=>states.getAll());
  const record = (owner,t) => transaction(owner,'readonly',records=>records.get(t));
  async function seed(owner) {
    await transaction(owner,'readwrite',(records,states) => {
      const q=records.getAllKeys();
      q.onsuccess=()=>q.result.forEach(t=>{
        const state=states.get(t);
        state.onsuccess=()=>{if(!state.result) states.put(stateFor(t,null,'put'));};
      });
    });
  }
  // All network acknowledgements compare operation IDs. A delete/undo made while
  // an upload is in flight must remain queued with the server's new revision.
  async function acknowledge(owner, pending, row) {
    await transaction(owner,'readwrite',(records,states) => {
      const q=states.get(pending.t);
      q.onsuccess=()=>{
        const state=q.result;if(!state || state.id!==row.id)return;
        const current=state.operationId===pending.operationId;
        states.put({...state,revision:row.revision,deleted:row.deleted,pending:current?null:state.pending});
        if(current&&row.deleted) records.delete(state.t);
      };
    });
  }
  async function apply(owner, row, record) {
    await transaction(owner,'readwrite',(records,states) => {
      const q=states.get(row.t);
      q.onsuccess=()=>{
        const previous=q.result;
        // Never overwrite an operation made since the download started.
        if(previous?.pending)return;
        states.put({t:row.t,id:row.id,revision:row.revision,deleted:row.deleted,pending:null});
        if(row.deleted)records.delete(row.t);else records.put(record);
      };
    });
  }
  window.PoseWearHistoryStore={tx,states,record,seed,acknowledge,apply};
})();
