'use strict';
(() => {
  const M = window.PoseWearUserMaterials, A = window.APP, {esc} = window.PoseWearCatalog;
  const $ = selector => document.querySelector(selector);
  let page = 1, total = 0, loading = false, revision = 0, viewedOwner = null, previousStatus = '', editing = null;
  let pickerPage = 1;
  const section = document.createElement('section');
  section.id = 'myMaterials'; section.className = 'account-card'; section.hidden = true;
  section.innerHTML = `<h2 tabindex="-1">我的素材</h2><p class="fine">上传后保存到账号，仅本人可使用；管理员可查看、下载和禁用。从我的素材移除后，后台仍保留。</p>
    <form class="my-material-tools"><label><span>类型</span><select id="myMaterialType"><option value="portrait">人物</option><option value="costume">服装</option></select></label>
    <label class="my-material-search"><span class="sr-only">搜索我的素材</span><input id="myMaterialQuery" type="search" placeholder="搜索我的素材"></label><button type="submit">搜索</button>
    <button type="button" class="pri" id="myMaterialUpload">上传素材</button><input id="myMaterialFile" type="file" accept="image/jpeg,image/png,image/webp" hidden multiple></form>
    <p id="myMaterialStatus" role="status"></p><div id="myMaterialGrid"></div><div class="my-material-pages"><button type="button" id="myMaterialPrevious">上一页</button><span id="myMaterialPage"></span><button type="button" id="myMaterialNext">下一页</button></div>`;
  $('#accountSec .account-grid').append(section);
  const dialog = document.createElement('dialog'); dialog.id = 'myMaterialEdit';
  const fields = [['ti','名称'],['cat','分类'],['catEn','英文分类'],['kw','标签 / 关键词'],['zh','中文描述'],['en','英文描述'],['ja','日文描述'],['no','编号'],['sec','类型'],['len','发长'],['st','发型']];
  dialog.innerHTML = `<form><h2>编辑素材</h2>${fields.map(([key,label])=>`<label><span>${label}</span>${['zh','en','ja'].includes(key)?`<textarea name="${key}" rows="3" maxlength="4000"></textarea>`:`<input name="${key}" maxlength="${key==='ti'?180:key==='kw'?2000:80}"${key==='ti'?' required':''}>`}</label>`).join('')}<p role="status"></p><footer><button type="button" data-close>取消</button><button type="submit" class="pri">保存</button></footer></form>`;
  document.body.append(dialog);
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  const nav = document.createElement('button'); nav.type = 'button'; nav.dataset.accountSection = 'materials';
  nav.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 4 4 3-3 4 4"/></svg><span>我的素材</span>'; nav.setAttribute('aria-controls', 'myMaterials');
  $('.account-member-nav')?.append(nav);
  nav.onclick = () => {
    for (const button of document.querySelectorAll('[data-account-section]')) button.removeAttribute('aria-current');
    nav.setAttribute('aria-current','page'); section.querySelector('h2').focus(); section.scrollIntoView({block:'start'}); refresh();
  };
  function status(error) { $('#myMaterialStatus').textContent = error?.message || error || ''; }
  function draw(items) {
    $('#myMaterialGrid').innerHTML = items.map(item => `<article class="my-material-card">${item.disabled?'<div class="my-material-disabled">已禁用</div>':`<img src="${esc(item.t)}" alt="" loading="lazy">`}<div><strong translate="no">${esc(item.ti)}</strong><div class="my-material-actions"><button type="button" data-use="${esc(item.k)}"${item.disabled?' disabled':''}>加入工作台</button><button type="button" data-edit="${item.id.slice(5)}">编辑</button><button type="button" data-remove="${item.id.slice(5)}">移除</button></div></div></article>`).join('');
    if (!items.length) status('暂无素材，上传人物或服装后可在此重复使用。');
    $('#myMaterialPrevious').disabled = page <= 1;
    $('#myMaterialNext').disabled = page * 20 >= total;
    $('#myMaterialPage').textContent = `${page} / ${Math.max(1, Math.ceil(total / 20))}`;
  }
  async function refresh() {
    if (section.hidden || document.body.dataset.tab !== 'account') return;
    const turn = ++revision; loading = true; status('正在加载…');
    try {
      const result = await M.list({type:$('#myMaterialType').value,q:$('#myMaterialQuery').value.trim(),page});
      if (turn !== revision) return;
      if (!result.items.length && result.total && page > 1) {page--; return refresh();}
      total = result.total; status(); draw(result.items);
    } catch (error) { if (turn === revision && error.name !== 'AbortError') {$('#myMaterialGrid').replaceChildren(); status(error);} }
    finally {if (turn === revision) loading = false;}
  }
  section.querySelector('form').onsubmit = event => {event.preventDefault(); page = 1; refresh();};
  $('#myMaterialType').onchange = () => {page = 1; refresh();};
  $('#myMaterialPrevious').onclick = () => {if (!loading && page > 1) {page--; refresh();}};
  $('#myMaterialNext').onclick = () => {if (!loading && page * 20 < total) {page++; refresh();}};
  $('#myMaterialUpload').onclick = () => {if (M.requireLogin()) $('#myMaterialFile').click();};
  $('#myMaterialFile').onchange = async event => {
    const files = [...event.target.files], type = $('#myMaterialType').value; event.target.value = '';
    $('#myMaterialUpload').disabled = true;
    try {for (const file of files) {status('正在上传素材…'); await M.upload(file, type);} page = 1; await refresh();}
    catch (error) {if (error.name !== 'AbortError') status(error);}
    finally {$('#myMaterialUpload').disabled = false;}
  };
  section.onclick = async event => {
    const button = event.target.closest('[data-use],[data-edit],[data-remove]'); if (!button) return;
    try {
      if (button.dataset.use) {await M.verify([button.dataset.use]); await window.WB.pick(A.ITEMS[button.dataset.use]); return;}
      const id = button.dataset.edit || button.dataset.remove, row = M.rows.get(id);
      if (button.dataset.edit) {
        editing = id; for (const [key] of fields) dialog.querySelector(`[name=${key}]`).value = row.payload[key] || '';
        for (const key of ['no','sec','len','st']) {const input=dialog.querySelector(`[name=${key}]`); input.disabled=row.type!=='portrait'; input.closest('label').hidden=input.disabled;}
        dialog.querySelector('[role=status]').textContent = ''; dialog.showModal(); return;
      }
      if (confirm(window.PWLocale.t('从我的素材移除后将无法使用，后台仍保留图片和资料。确认移除？'))) await M.remove(id);
    } catch (error) {status(error);}
  };
  dialog.querySelector('form').onsubmit = async event => {
    event.preventDefault(); const button = dialog.querySelector('[type=submit]'); button.disabled = true;
    try {await M.edit(editing,Object.fromEntries(new FormData(event.target))); dialog.close();}
    catch (error) {dialog.querySelector('[role=status]').textContent = window.PWLocale.t(error.message);}
    finally {button.disabled = false;}
  };
  const picker = document.createElement('div'); picker.id = 'pkPrivateSource'; picker.hidden = true;
  picker.innerHTML = `<div class="seg sm"><button type="button" data-private-source="public" aria-pressed="true">公共图库</button><button type="button" data-private-source="private" aria-pressed="false">我的素材</button></div><button type="button" id="pkPrivateMore" hidden>加载更多</button>`;
  $('#pkG').before(picker);
  picker.onclick = event => {
    const button = event.target.closest('[data-private-source]');
    if (!button) return;
    if (button.dataset.privateSource === 'private' && !M.requireLogin()) {window.WB.closePicker();return;}
    pickerPage = 1; window.WB.setPickerSource(button.dataset.privateSource);
  };
  $('#pkPrivateMore').onclick = () => {pickerPage++; window.WB.setPickerSource('private', true);};
  window.PoseWearUserMaterialsUI = {
    pickerSource(type, selected) {
      picker.hidden = !['portrait','costume'].includes(type);
      for (const button of picker.querySelectorAll('[data-private-source]')) button.setAttribute('aria-pressed',String(button.dataset.privateSource === selected));
      $('#pkPrivateMore').hidden = true;
    },
    async pickerItems(type, append) {
      if (!append) pickerPage = 1;
      const result = await M.list({type,page:pickerPage,pageSize:100});
      $('#pkPrivateMore').hidden = pickerPage * 100 >= result.total;
      return result.items.filter(A.ok);
    },
  };
  window.PoseWearAccount.subscribe(state => {
    const next = state.user?.id || null; section.hidden = !next; nav.hidden = !next;
    const shouldRefresh = state.status === 'ready' && (viewedOwner !== next || previousStatus !== 'ready');
    previousStatus = state.status;
    if (viewedOwner !== next) {viewedOwner = next; revision++; $('#myMaterialGrid').replaceChildren(); dialog.close(); page = 1;}
    if (shouldRefresh) refresh();
  });
  addEventListener('pw:materials-identity', () => {
    revision++; loading = false; $('#myMaterialGrid').replaceChildren(); status(); dialog.close(); page = 1;
  });
  new MutationObserver(()=>{if(document.body.dataset.tab === 'account') refresh();}).observe(document.body,{attributes:true,attributeFilter:['data-tab']});
  addEventListener('pw:materials-change',refresh);
})();
