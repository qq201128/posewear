'use strict';
(() => {
  // Global Command Palette (⌘K / Ctrl+K) backed by PoseWearCatalog.
  const C = window.PoseWearCatalog;
  if (!C) return;
  const { $, esc, COLLECTIONS, UTILITY_TABS, PFX, FDEF, TNAME } = C;

  let app = null;
  let prevFocus = null;
  let activeIndex = 0;
  let visibleItems = [];
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const iconPaths = {
    library: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    studio: '<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M8 21h8m-4-4v4"/>',
    account: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3H4Z"/>',
    create: '<path d="m6 3 15 9-15 9V3Z"/>',
    upload: '<path d="M7 18H5a4 4 0 0 1-1-8 8 8 0 0 1 15-1 5 5 0 0 1 0 10h-2M12 21V10m-4 4 4-4 4 4"/>',
    settings: '<path d="m10 2 4 0 1 4 4 1 2 4-3 3 1 4-4 2-3-3-4 1-3-4 2-3-1-4 4-1 0-4Z"/><circle cx="12" cy="12" r="3"/>',
  };
  const commandIcon = key => `<svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths[key] || iconPaths.library}</svg>`;

  async function enterStudio(upload = false) {
    await app.continueCreation();
    if (app.st.tab !== 'studio') return;
    if (!$('#wbResultAdd').hidden) $('#wbResultAdd').click();
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (upload) {
      $('#studioReferences').open = true;
      $('#wbDrop').focus({preventScroll:true});
    } else $('#wbPrompt').focus({preventScroll:true});
  }

  function buildCatalog() {
    const list = [
      {g:'导航',id:'nav:library',label:'素材库',description:'浏览和管理素材',icon:'library',kw:'library browse 素材集',run:()=>app.setTab(PFX[app.st.tab] ? app.st.tab : 'pose')},
      {g:'导航',id:'nav:studio',label:'工作台',description:'开始创作与编辑',icon:'studio',kw:'studio editor 工作台',run:()=>enterStudio()},
      {g:'导航',id:'nav:account',label:'我的',description:'查看个人中心',icon:'account',kw:'account profile 我的 账号',run:()=>app.setTab('account')},
      {g:'命令',id:'act:new',label:'新建创作',description:'创建新的作品',icon:'create',hint:modifier+' N',kw:'new create 新建',run:()=>enterStudio()},
      {g:'命令',id:'act:upload',label:'上传素材',description:'上传本地文件',icon:'upload',hint:modifier+' U',kw:'upload local 上传 图片',run:()=>enterStudio(true)},
      {g:'命令',id:'act:cfg',label:'设置',description:'调整应用设置',icon:'settings',hint:modifier+' ,',kw:'api key comfyui sd.cpp settings 设置 配置 ローカル',run:()=>window.WB.cfgOpen()},
      {
        g: '快捷操作',
        id: 'act:sketch',
        label: '开始速写定时练习（60s）',
        kw: 'sketch gesture timer croquis 速写 计时 练习 クロッキー',
        hint: '60s',
        run: () => app.sketchOpen({ dur: 60 }),
      },
      {
        g: '快捷操作',
        id: 'act:shuffle',
        label: '工作台 · 随机一组参考搭配',
        kw: 'studio shuffle random 工作台 灵感 随机 シャッフル スタジオ',
        run: async () => {
          await app.setTab('studio');
          await window.WB.showExamples(true);
        },
      },
      {
        g: '快捷操作',
        id: 'act:dock',
        label: app.isTrayOpen() ? '收起参考篮' : '查看已选参考',
        kw: 'dock tray workspace 悬浮 创作台 パネル',
        run: () => (app.isTrayOpen() ? app.closeTray() : app.openTray()),
      },
      {
        g: '快捷操作',
        id: 'act:theme',
        label: '切换深浅外观',
        kw: 'theme dark light 外观 深色 浅色 ダーク ライト',
        hint: 'T',
        run: () => window.PoseWearTheme.toggle(),
      },
      {
        g: '快捷操作',
        id: 'act:lang',
        label: '切换素材描述语言（中 / 英）',
        kw: 'language prompt en zh 语言 英文 中文 言語',
        hint: 'L',
        run: () => app.setLang(app.st.lang === 'zh' ? 'en' : 'zh'),
      },
    ];

    if (app.st.tab === 'studio' && !$('#wbExportBoard')?.hidden && !$('#wbExportBoard').disabled) {
      list.push({
        g: '快捷操作',
        id: 'act:export',
        label: '导出参考画板拼图 PNG',
        kw: 'export board moodboard png 导出 拼图 書き出し',
        run: () => $('#wbExportBoard')?.click(),
      });
    }

    for (const col of COLLECTIONS) {
      const count = $(`#libraryMenu [data-tab="${col.id}"] [data-stat]`)?.textContent || '';
      list.push({
        g: '跳转栏目',
        id: 'tab:' + col.id,
        tab: col.id,
        label: col.title,
        kw: `${col.keywords} ${col.title} ${col.label}`,
        hint: count ? String(count) : '',
        run: () => app.setTab(col.id),
      });
    }

    for (const tab of UTILITY_TABS) {
      if (['studio','account'].includes(tab.id)) continue;
      const count = tab.id === 'fav'
        ? app.st.fav.size
        : tab.id === 'recent'
          ? app.st.rec.length
          : tab.id === 'history'
            ? ($('#nHist')?.textContent || '')
            : '';
      list.push({
        g: '跳转栏目',
        id: 'tab:' + tab.id,
        tab: tab.id,
        label: tab.cmdLabel,
        kw: `${tab.keywords} ${tab.cmdLabel}`,
        hint: count ? String(count) : '',
        run: () => tab.id === 'studio' ? app.continueCreation() : app.setTab(tab.id),
      });
    }

    return list;
  }

  function render() {
    const rawQuery = ($('#cmdQ').value || '').trim();
    const q = rawQuery.toLowerCase();
    const all = buildCatalog();
    const tr = window.PWLocale ? s => window.PWLocale.t(s) : s => s;

    visibleItems = q
      ? all.filter(item => `${item.label} ${tr(item.label)} ${item.description || ''} ${tr(item.description || '')} ${item.kw}`.toLowerCase().includes(q))
      : all;

    if (q && FDEF[app.st.tab]) {
      visibleItems.unshift({
        g: '当前图库搜索',
        id: 'search',
        label: `搜索「${rawQuery}」`,
        kw: q,
        hint: TNAME[app.st.tab],
        run: () => app.applySearch(rawQuery),
      });
    }

    activeIndex = Math.min(activeIndex, Math.max(0, visibleItems.length - 1));
    const listEl = $('#cmdList');
    if (!visibleItems.length) {
      listEl.innerHTML = '<div class="cmd-empty">没有找到匹配的命令或栏目</div>';
      $('#cmdQ').removeAttribute('aria-activedescendant');
      return;
    }

    let html = '';
    let lastGroup = '';
    visibleItems.forEach((item, index) => {
      if (item.g !== lastGroup) {
        html += `<div class="cmd-g">${esc(item.g)}</div>`;
        lastGroup = item.g;
      }
      const selected = index === activeIndex;
      const hint = item.hint ? `<small>${esc(item.hint)}</small>` : `<i class="cmd-arrow" aria-hidden="true">${selected ? '↵' : '→'}</i>`;
      html += `<button type="button" id="cmdOption${index}" class="cmd-it ${selected ? 'on' : ''}" role="option" aria-selected="${selected}" data-ci="${index}" data-command="${item.id}">${commandIcon(item.icon)}<span class="cmd-copy"><b>${esc(item.label)}</b>${item.description ? `<span>${esc(item.description)}</span>` : ''}</span>${hint}</button>`;
    });

    listEl.innerHTML = html;
    $('#cmdQ').setAttribute('aria-activedescendant','cmdOption'+activeIndex);
    listEl.querySelector('.cmd-it.on')?.scrollIntoView({ block: 'nearest' });
  }

  function open() {
    const box = $('#cmdPal');
    if (!box || !box.hidden || !app) return;
    if (document.querySelector('[role=dialog]:not([hidden]):not(#sketch)')) return;
    if (window.PoseWearSketch?.isOpen()) window.PoseWearSketch.close();
    prevFocus = document.activeElement;
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#cmdQ').setAttribute('aria-expanded','true');
    $('#cmdShortcut').textContent = modifier+'K';
    $('#cmdQ').value = '';
    activeIndex = 0;
    render();
    $('#cmdQ').focus({ preventScroll: true });
  }

  function close() {
    const box = $('#cmdPal');
    if (!box || box.hidden) return;
    box.hidden = true;
    $('#cmdQ').setAttribute('aria-expanded','false');
    if (!document.querySelector('[role=dialog]:not([hidden])')) document.body.style.overflow = '';
    if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
    prevFocus = null;
  }

  async function execute(index) {
    const item = visibleItems[index];
    if (!item) return;
    close();
    try {await item.run();}
    catch(error) {console.error('Command failed',item.id,error); app.toast('命令执行失败，请重试');}
  }

  function isOpen() {
    const box = $('#cmdPal');
    return !!(box && !box.hidden);
  }

  function handleKey(e) {
    if (!isOpen()) return false;
    if ((e.ctrlKey || e.metaKey) && ['n','u',','].includes(e.key.toLowerCase())) {
      e.preventDefault();
      const id = {n:'act:new',u:'act:upload',',':'act:cfg'}[e.key.toLowerCase()];
      const command = buildCatalog().find(item=>item.id===id);
      close(); Promise.resolve(command.run()).catch(error=>{console.error(error);app.toast('命令执行失败，请重试');});
      return true;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleItems.length) {
        activeIndex = (activeIndex + 1) % visibleItems.length;
        render();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleItems.length) {
        activeIndex = (activeIndex - 1 + visibleItems.length) % visibleItems.length;
        render();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      execute(activeIndex);
    } else if (e.key === 'Tab') {
      app.trapTab(e, $('#cmdPal'));
    }
    return true;
  }

  function init(appApi) {
    app = appApi;
    $('#qKbd')?.addEventListener('click', open);
    $('#cmdClose').onclick = close;
    $('#cmdHelp').onclick = () => {close(); app.openHelp();};
    $('#cmdQ')?.addEventListener('input', () => {
      activeIndex = 0;
      render();
    });
    $('#cmdList')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-ci]');
      if (btn) execute(+btn.dataset.ci);
    });
    $('#cmdPal')?.addEventListener('click', e => {
      if (e.target.id === 'cmdPal') close();
    });
  }

  window.PoseWearCommandPalette = { init, open, close, isOpen, handleKey };
  if (window.APP) init(window.APP);
  else addEventListener('DOMContentLoaded', () => { if (window.APP) init(window.APP); }, {once: true});
})();
