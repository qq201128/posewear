'use strict';
(() => {
  const { $, esc } = window.PoseWearCatalog;
  const studio = $('#studio'), narrow = matchMedia('(max-width:1023px)');
  const star = PoseWearCostume.star;
  const shareIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h6v6m0-6L10 15M10 5H4v16h16v-6"/></svg>';
  const phone = document.createElement('section');
  phone.id = 'mobileStudioPreview';
  phone.setAttribute('aria-label','手机端预览');
  phone.innerHTML = `<div class="mobile-phone"><header><button type="button" id="mobilePhoneBack" aria-label="返回创作设置">‹</button><b translate="no">衣序</b><details id="mobilePhoneMenu"><summary aria-label="更多操作">···</summary><div><button type="button" data-phone-action="board">参考画板</button><button type="button" data-phone-action="download">下载</button><button type="button" data-phone-action="edit">创作设置</button></div></details></header><div class="mobile-phone-photo"><img id="mobilePhoneImage" alt=""><span id="mobilePhoneCount"></span><button type="button" id="mobilePhoneExpand" aria-label="查看大图"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg></button></div><footer><div class="mobile-phone-title"><h2 id="mobilePhoneTitle"></h2><button type="button" id="mobilePhoneFavorite" aria-label="收藏" aria-pressed="false">${star}</button><button type="button" id="mobilePhoneShare" aria-label="分享链接">${shareIcon}</button></div><p id="mobilePhoneDescription"></p><div id="mobilePhoneThumbnails" role="group" aria-label="参考素材"></div></footer></div>`;
  $('#studioPreview').prepend(phone);
  $('#mobilePhoneTitle').setAttribute('translate','no');
  $('#mobilePhoneDescription').setAttribute('translate','no');
  const imageError=document.createElement('div');
  imageError.id='mobilePhoneError'; imageError.hidden=true; imageError.setAttribute('role','alert');
  imageError.innerHTML='<p>图片加载失败，请重试</p><button type="button" id="mobilePhoneRetry">重试</button>';
  phone.querySelector('.mobile-phone-photo').append(imageError);
  const actions = document.createElement('div');
  actions.id = 'mobileStudioActions';
  actions.innerHTML = '<label><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 5h4m-3 14h2"/></svg><select id="mobilePreviewMode" aria-label="预览方式"><option value="phone">手机端预览</option><option value="board">参考画板</option><option value="result" disabled>生成结果</option></select></label><button type="button" id="mobileGenerate" class="pri">生成</button>';
  studio.append(actions);
  const lightbox = document.createElement('div');
  lightbox.id = 'mobilePhoneLightbox'; lightbox.hidden = true;
  lightbox.setAttribute('role','dialog'); lightbox.setAttribute('aria-modal','true'); lightbox.setAttribute('aria-label','大图预览');
  lightbox.innerHTML = '<button type="button" id="mobilePhoneLightboxClose" aria-label="关闭">×</button><img alt="">';
  document.body.append(lightbox);
  let selectedId = null, items = [], current = null, scheduled = false;

  function render() {
    scheduled = false;
    items = WB.previewItems();
    const index = Math.max(0,items.findIndex(item=>item.resultIndex !== undefined ? item.active : item.id===selectedId));
    current = items[index]; selectedId = current?.id || null;
    const active = APP.st.tab === 'studio' && narrow.matches && studio.dataset.view === 'preview' && current && $('#mobilePreviewMode').value === 'phone' && $('#wbErr').hidden && !WB.busy();
    if (!active) {closeImage(false); $('#mobilePhoneMenu').open=false;}
    studio.classList.toggle('phone-preview-active',!!active);
    const busy = WB.busy();
    $('#mobileGenerate').disabled = !busy && $('#wbGo').disabled;
    $('#mobileGenerate').textContent = busy ? '停止' : '生成';
    $('#mobileStudioActions').hidden = studio.dataset.view !== 'preview';
    $('#mobilePreviewMode [value=result]').disabled=!WB.resultCount();
    if (!active) return;
    const image = $('#mobilePhoneImage');
    if (image.getAttribute('src') !== current.source) {imageError.hidden=true;image.referrerPolicy=current.referrerPolicy || '';image.src=current.source;}
    image.alt = current.title; phone.dataset.type = current.type;
    $('#mobilePhoneTitle').textContent = current.title;
    $('#mobilePhoneTitle').title = current.title;
    $('#mobilePhoneDescription').textContent = current.description;
    $('#mobilePhoneCount').textContent = `${index+1}/${items.length}`;
    $('#mobilePhoneThumbnails').innerHTML = items.map((item,i)=>`<button type="button" data-phone-index="${i}" aria-label="${esc(item.title)}" aria-pressed="${i===index}"><img src="${esc(item.thumbnail)}" alt=""${item.referrerPolicy ? ` referrerpolicy="${esc(item.referrerPolicy)}"` : ''}></button>`).join('');
    $('#mobilePhoneFavorite').disabled = !current.key;
    $('#mobilePhoneFavorite').setAttribute('aria-pressed',String(!!current.key && APP.st.fav.has(current.key)));
    $('#mobilePhoneShare').disabled = !current.key;
    $('#mobilePhoneShare').title = current.key ? '分享链接' : '本机图片请下载后分享';
    $('[data-phone-action=download]').hidden = current.resultIndex === undefined;
  }
  function schedule() {if (!scheduled) {scheduled=true; requestAnimationFrame(render);}}
  function edit() {$('#studioEditTab').click(); $('#wbPrompt').focus({preventScroll:true});}
  $('#mobilePhoneBack').onclick = edit;
  $('#mobilePreviewMode').onchange = () => {
    if ($('#mobilePreviewMode').value==='result') {
      $('#mobilePreviewMode').value='phone'; WB.selectPreviewResult(0);
    }
    schedule();
  };
  $('#mobileGenerate').onclick = () => WB.busy() ? WB.stop() : $('#wbGo').click();
  $('#mobilePhoneThumbnails').onclick = event => {
    const button = event.target.closest('[data-phone-index]');
    if (!button) return;
    const item = items[Number(button.dataset.phoneIndex)]; selectedId=item.id;
    if (item.resultIndex !== undefined) WB.selectPreviewResult(item.resultIndex);
    render();
    $(`[data-phone-index="${button.dataset.phoneIndex}"]`)?.focus({preventScroll:true});
  };
  $('#mobilePhoneFavorite').onclick = () => {if (current?.key) {APP.toggleFav(current.key); render();}};
  $('#mobilePhoneShare').onclick = () => {
    const item = current?.key && APP.ITEMS[current.key];
    if (!item) return;
    const url = new URL(location.href); url.search='';
    url.hash = `${item.type}/${encodeURIComponent(item.id)}` + (item.angles ? `/${encodeURIComponent(item.angles[current.angle].zh)}` : '');
    APP.copy(url.href,'分享链接');
  };
  $('#mobilePhoneMenu').onclick = event => {
    const action = event.target.closest('[data-phone-action]')?.dataset.phoneAction;
    if (!action) return;
    $('#mobilePhoneMenu').open=false;
    if (action==='board') {$('#mobilePreviewMode').value='board'; render();}
    if (action==='edit') edit();
    if (action==='download' && current?.resultIndex!==undefined) $('#wbDl').click();
  };
  const menu = $('#mobilePhoneMenu');
  document.addEventListener('pointerdown',event=>{if(!menu.contains(event.target))menu.open=false;});
  menu.addEventListener('focusout',event=>{if(event.relatedTarget&&!menu.contains(event.relatedTarget))menu.open=false;});
  menu.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!menu.open)return;
    event.preventDefault();event.stopPropagation();menu.open=false;menu.querySelector('summary').focus();
  });
  $('#mobilePhoneExpand').onclick = () => {
    if (!current) return;
    const image = lightbox.querySelector('img'); image.referrerPolicy=current.referrerPolicy || '';
    image.src=current.source; image.alt=current.title; lightbox.hidden=false;
    document.body.style.overflow='hidden'; $('#mobilePhoneLightboxClose').focus();
  };
  function closeImage(restoreFocus = true) {
    if (lightbox.hidden) return;
    lightbox.hidden=true; lightbox.querySelector('img').removeAttribute('src');
    if (!document.querySelector('[role=dialog]:not([hidden])')) document.body.style.overflow='';
    if(restoreFocus)$('#mobilePhoneExpand').focus({preventScroll:true});
  }
  $('#mobilePhoneLightboxClose').onclick=closeImage;
  lightbox.onclick=event=>{if(event.target===lightbox)closeImage();};
  lightbox.onkeydown=event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeImage();}
    if(event.key==='Tab')APP.trapTab(event,lightbox);
  };
  $('#mobilePhoneImage').onload=()=>{imageError.hidden=true;};
  $('#mobilePhoneImage').onerror=()=>{imageError.hidden=false;console.error('Mobile preview image failed to load',$('#mobilePhoneImage').currentSrc);};
  $('#mobilePhoneRetry').onclick=()=>{imageError.hidden=true;$('#mobilePhoneImage').src=current.source;};
  document.addEventListener('posewear:studio-change',schedule);
  document.addEventListener('posewear:studio-preview',schedule);
  new MutationObserver(schedule).observe(studio,{attributes:true,attributeFilter:['data-view']});
  new MutationObserver(schedule).observe(document.body,{attributes:true,attributeFilter:['data-tab']});
  new MutationObserver(schedule).observe($('#wbGo'),{childList:true,attributes:true,attributeFilter:['disabled','class']});
  new MutationObserver(schedule).observe($('#wbErr'),{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  narrow.addEventListener('change',schedule);
  render();
})();
