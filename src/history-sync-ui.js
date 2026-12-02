'use strict';
(() => {
  const sync=window.PoseWearHistorySync;
  const panels=[];
  for(const target of ['.hist-description','#wbHist']) {
    const anchor=document.querySelector(target);if(!anchor)continue;
    const panel=document.createElement('p');panel.className='history-sync fine';panel.setAttribute('role','status');
    const label=document.createElement('span'),button=document.createElement('button');
    button.type='button';button.className='sm ghost';button.textContent='重新同步';button.onclick=()=>sync.sync();
    panel.append(label,' ',button);anchor.after(panel);panels.push({panel,label,button});
  }
  sync.subscribe(state=>{
    const text={guest:'游客生成记录仅保存在本机',pending:'生成记录等待同步',syncing:'正在同步生成记录…',synced:'生成记录已同步',error:'生成记录同步失败，本机记录和待同步操作已保留'}[state.status];
    for(const {panel,label,button} of panels){
      panel.hidden=state.status==='guest';
      label.textContent=window.PWLocale.t(text)+(state.error?'：'+state.error:'');
      button.hidden=state.status==='guest';button.disabled=state.status==='syncing';
    }
  });
  addEventListener('pw:history-synced',event=>{
    if(event.detail.owner!==window.PoseWearAccountStorage.owner())return;
    const updates=[window.WB?.db.refreshHist()];
    if(document.body.dataset.tab==='history')updates.push(window.HIS?.refresh());
    Promise.all(updates).catch(error=>{
      if(event.detail.owner===window.PoseWearAccountStorage.owner())window.APP.toast(window.PWLocale.t('生成记录读取失败。')+' '+error.message);
    });
  });
})();
