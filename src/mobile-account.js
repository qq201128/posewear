'use strict';
(() => {
  const {$} = PoseWearCatalog;
  const narrow = matchMedia('(max-width:1023px)'), account = $('#accountSec');
  const icon = path=>`<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  const icons = {
    image:icon('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 4 4 3-3 4 4"/>'),
    folder:icon('<path d="M3 6h7l2 3h9v11H3V6Zm0 3h18"/>'),
    clock:icon('<circle cx="12" cy="12" r="9"/><path d="M12 6v7l4 2"/>'),
    star:PoseWearCostume.star,
    mail:icon('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="m3 5 9 8 9-8"/>'),
    settings:icon('<path d="m9 3 1-2h4l1 2 3 2 2 1v4l2 2-2 2v4l-2 1-3 2-1 2h-4l-1-2-3-2-2-1v-4l-2-2 2-2V6l2-1 3-2Z"/><circle cx="12" cy="12" r="4"/>'),
    help:icon('<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 3m0 3v.1"/>'),
    feedback:icon('<path d="M11 4H3v17h17v-8M9 16l2-6L20 1l3 3-9 9-5 3Z"/>'),
    info:icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v7m0-11v1"/>'),
    crown:icon('<path d="m3 7 5 4 4-7 4 7 5-4-3 13H6L3 7Z"/>'),
  };
  const mobile = document.createElement('div');
  mobile.id = 'mobileAccountContent';
  const metric = (id,label,glyph,go)=>`<button type="button" data-mobile-account-go="${go}">${glyph}<b id="${id}">—</b><span>${label}</span></button>`;
  mobile.innerHTML = `<section class="mobile-membership"><header><h2>我的会员</h2><span>会员功能尚未开放</span></header><div class="mobile-membership-banner"><i>${icons.crown}</i><div><b>会员功能尚未开放</b><p>当前可使用已有创作功能</p></div><button type="button" disabled>开通会员</button></div></section>` +
    `<section class="mobile-creations"><header><h2>我的创作</h2><button type="button" data-mobile-account-go="history">查看全部 <span aria-hidden="true">›</span></button></header><div class="mobile-creation-metrics">${metric('mobileCreationCount','作品数',icons.image,'history')}${metric('mobileReferenceCount','参考素材',icons.folder,'references')}${metric('mobileRecentCount','最近使用',icons.clock,'recent')}${metric('mobileFavoriteCount','收藏',icons.star,'fav')}</div><p id="mobileAccountCountError" role="status" hidden></p><button type="button" id="mobileAccountCountRetry" hidden>重试</button></section>` +
    `<section class="mobile-account-menu"><button type="button" class="mobile-notifications" disabled>${icons.mail}<span>消息通知</span><small>未开放</small><i aria-hidden="true">›</i></button><details id="mobileAccountSettings"><summary>${icons.settings}<span>系统设置</span><i aria-hidden="true">›</i></summary><div id="mobileAccountSettingsBody"></div></details><button type="button" id="mobileAccountHelp">${icons.help}<span>帮助中心</span><i aria-hidden="true">›</i></button><a href="https://github.com/atuizz/posewear/issues/new" target="_blank" rel="noopener">${icons.feedback}<span>意见反馈</span><i aria-hidden="true">›</i></a><button type="button" id="mobileAccountAbout">${icons.info}<span>关于衣序</span><i aria-hidden="true">›</i></button></section>`;
  $('#accountMobileExtras').before(mobile);
  const preferences = $('#accountPreferences'), api = $('#accountApiTitle').closest('section');
  const slots = [preferences,api].map(element=>{
    const marker=document.createComment('mobile account control location');
    element.before(marker); return {element,marker};
  });
  let placed = false, countRequest = 0;

  function place() {
    const next = narrow.matches && !PoseWearAccount.getSnapshot().user;
    if (placed === next) return;
    placed = next;
    if (next) slots.forEach(({element})=>$('#mobileAccountSettingsBody').append(element));
    else slots.forEach(({element,marker})=>marker.after(element));
  }
  function renderCounts() {
    const visible = key=>APP.ITEMS[key] && APP.ok(APP.ITEMS[key]);
    $('#mobileReferenceCount').textContent = APP.st.sel.filter(visible).length;
    $('#mobileRecentCount').textContent = APP.st.rec.filter(visible).length;
    $('#mobileFavoriteCount').textContent = [...APP.st.fav].filter(visible).length;
  }
  async function refreshCounts() {
    if (!narrow.matches || document.body.dataset.tab!=='account') return;
    const request=++countRequest;
    renderCounts(); $('#mobileCreationCount').textContent='—';
    $('#mobileAccountCountError').hidden=true; $('#mobileAccountCountRetry').hidden=true;
    try {
      await APP.needKeys([...APP.st.fav,...APP.st.rec,...APP.st.sel]);
      const records=await WB.db.hist();
      if(request!==countRequest)return;
      $('#mobileCreationCount').textContent=records.length; renderCounts();
    } catch(error) {
      if(request!==countRequest)return;
      console.error('Unable to read mobile account counts',error);
      $('#mobileAccountCountError').textContent='个人内容读取失败，请重试';
      $('#mobileAccountCountError').hidden=false; $('#mobileAccountCountRetry').hidden=false;
    }
  }
  function syncIdentity(state) {
    const user=state.user;
    place();
    $('#accountMobileLogin').disabled=state.status==='loading';
    const avatar=$('.account-mobile-avatar');
    avatar.innerHTML=icon('<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3H4Z"/>');
    $('#accountMobileSignOut').hidden=!user;
    refreshCounts();
  }
  mobile.onclick=async event=>{
    const go=event.target.closest('[data-mobile-account-go]')?.dataset.mobileAccountGo;
    if(!go)return;
    if(go==='references'){await APP.setTab('pose');APP.openTray();}
    else await APP.setTab(go);
  };
  $('#mobileAccountHelp').onclick=()=>APP.openHelp();
  $('#mobileAccountAbout').onclick=()=>$('#privO').click();
  $('#mobileAccountCountRetry').onclick=refreshCounts;
  narrow.addEventListener('change',()=>{place();refreshCounts();});
  new MutationObserver(refreshCounts).observe(document.body,{attributes:true,attributeFilter:['data-tab']});
  addEventListener('pw:local-change',refreshCounts);
  place(); PoseWearAccount.subscribe(syncIdentity);
})();
