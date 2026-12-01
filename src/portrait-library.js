'use strict';
(() => {
  const {esc, $} = window.PoseWearCatalog;
  const keys = ['gender', 'age', 'setting', 'clothing', 'status'];
  const labels = {gender: '性别', age: '年龄', setting: '场景', clothing: '服饰', status: '状态'};
  const rules = {
    gender: {女性: /\b(woman|women|female|girl)\b|女性|女孩/i, 男性: /\b(man|men|male|boy)\b|男性|男孩/i},
    age: {青年: /\byoung\b|年轻|青年/i, 中年: /\bmiddle[- ]aged\b|中年/i, 老年: /\b(elderly|senior)\b|老年/i},
    setting: {室内: /\bindoor\b|室内/i, 户外: /\b(outdoor|outside)\b|户外|室外/i, 影棚: /\bstudio\b|\bplain .*background\b|纯色背景|影棚/i},
    clothing: {衬衫: /\b(shirt|blouse)\b|衬衫/i, 针织: /\b(sweater|knitwear|knitted)\b|针织|毛衣/i, 连衣裙: /\bdress\b|连衣裙/i, 西装: /\b(suit|blazer)\b|西装/i, 吊带: /\b(camisole|tank top)\b|吊带/i},
  };
  const metadata = new WeakMap();
  const imageIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 5-6 4 4 3-3 5 6"/></svg>';
  const chevron = '<svg class="portrait-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
  let styleOpen = false;

  function values(item, key) {
    if (key === 'status') {
      const state = window.APP.st;
      return [state.fav.has(item.k) && '已收藏', state.sel.includes(item.k) && '已入篮'].filter(Boolean);
    }
    if (!metadata.has(item)) {
      const text = `${item.zh || ''} ${item.en || ''}`;
      const result = Object.fromEntries(Object.entries(rules).map(([field, choices]) => {
        const matched = Object.entries(choices).filter(([, rule]) => rule.test(text)).map(([label]) => label);
        return [field, matched.length ? matched : ['未标注']];
      }));
      metadata.set(item, result);
    }
    return metadata.get(item)[key] || [];
  }

  function select(key, label, options, selected = '') {
    return `<div class="portrait-select${selected ? ' active' : ''}"><select aria-label="${label}" data-portrait-filter="${key}">` +
      `<option value="">${label}</option>${options.map(value => `<option value="${esc(value)}"${selected === value ? ' selected' : ''}>${esc(value)}</option>`).join('')}` +
      `</select>${chevron}</div>`;
  }

  function styleGroup(items, filters, key, label) {
    const choices = [...new Set(items.map(item => item[key]).filter(Boolean))];
    return `<div role="group" aria-label="${label}"><b>${label}</b>` + ['', ...choices].map(value =>
      `<button type="button" class="chip${(filters[key] || '') === value ? ' on' : ''}" data-k="${key}" data-v="${esc(value)}" aria-pressed="${(filters[key] || '') === value}">${esc(value || '全部')}</button>`
    ).join('') + '</div>';
  }

  function render(items, filters, sort) {
    const existing = $('.portrait-style');
    styleOpen = !!existing?.open;
    const style = ['sec', 'len', 'st'].map(key => filters[key]).filter(Boolean).join(' · ') || '全部风格';
    const facets = keys.map(key => {
      const options = key === 'status' ? ['已收藏', '已入篮'] : [...new Set(items.flatMap(item => values(item, key)))];
      return select(key, labels[key], options, filters[key]);
    }).join('');
    return `<div class="portrait-toolbar"><div class="portrait-facets"><details class="portrait-style"><summary><span>${esc(style)}</span>${chevron}</summary>` +
      `<div class="portrait-style-pop">${[['sec','类型'],['len','发长'],['st','发型']].map(([key,label]) => styleGroup(items, filters, key, label)).join('')}</div></details>${facets}</div>` +
      `<div class="portrait-order"><div class="portrait-select"><select data-portrait-sort aria-label="收藏排序"><option value="">全部人像</option><option value="fav"${sort === 'fav' ? ' selected' : ''}>收藏优先</option></select>${chevron}</div>` +
      `<div class="portrait-select"><select data-portrait-order aria-label="排序"><option value="def">最新上传</option><option value="id"${sort === 'id' ? ' selected' : ''}>编号倒序</option><option value="rank"${sort === 'rank' ? ' selected' : ''}>人气榜</option><option value="shuf"${sort === 'shuf' ? ' selected' : ''}>随机打乱</option></select>${chevron}</div></div>` +
      `<div class="portrait-view" role="group" aria-label="视图"><button type="button" data-portrait-view="grid" aria-label="网格视图" aria-pressed="true"><svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg></button><button type="button" data-portrait-view="list" aria-label="列表视图" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1"/></svg></button></div>` +
      '<button type="button" class="portrait-clear" data-portrait-clear>清空筛选</button></div>';
  }

  function restoreFilters() {
    $('.portrait-style').open = styleOpen;
    syncView(document.body.dataset.portraitView || 'grid');
  }

  function syncView(view) {
    document.body.dataset.portraitView = view;
    for (const button of document.querySelectorAll('[data-portrait-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.portraitView === view));
    }
  }

  function syncFilters(filters, sort) {
    for (const control of document.querySelectorAll('[data-portrait-filter]')) {
      control.value = filters[control.dataset.portraitFilter] || '';
      control.parentElement.classList.toggle('active', !!control.value);
    }
    const favorite = $('[data-portrait-sort]'), order = $('[data-portrait-order]');
    if (favorite) favorite.value = sort === 'fav' ? 'fav' : '';
    if (order) order.value = sort === 'fav' ? 'def' : sort;
  }

  function selectionChanged(selected) {
    const bar = $('#portraitSelection');
    if (!bar) return;
    const count = selected.size;
    bar.hidden = window.APP.st.tab !== 'portrait' || !count;
    $('#portraitSelectedCount').textContent = count;
    $('#portraitAddCount').textContent = `(${count})`;
  }

  function closeStyle(restoreFocus = false) {
    const style = $('.portrait-style[open]');
    if (!style) return;
    style.open = false;
    if (restoreFocus) style.querySelector('summary').focus();
  }

  addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.id = 'portraitSelection';
    bar.hidden = true;
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', '人像选择');
    bar.innerHTML = '<span class="portrait-selected-icon" aria-hidden="true">✓</span><span class="portrait-selection-count" aria-live="polite">已选择 <b id="portraitSelectedCount">0</b> 张</span><button type="button" data-portrait-cancel>取消选择</button><button type="button" class="pri" data-portrait-add><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 8 3-5m9 5-3-5M3 8h18l-2 12H5ZM9 11v6m6-6v6"/></svg><span>加入篮子</span><span id="portraitAddCount">(0)</span></button>';
    document.body.append(bar);
    $('#filters').addEventListener('change', event => {
      const control = event.target, A = window.APP;
      if (control.matches('[data-portrait-filter]')) A.st.f[control.dataset.portraitFilter] = control.value;
      else if (control.matches('[data-portrait-sort],[data-portrait-order]')) {
        A.st.sort = ['fav', 'id', 'rank', 'shuf'].includes(control.value) ? control.value : 'def';
        $('#sort').value = A.st.sort;
      } else return;
      A.apply();
    });
    document.addEventListener('click', event => {
      if (event.target.closest('[data-portrait-clear]')) $('#clearAll').click();
      if (event.target.closest('[data-portrait-view]')) syncView(event.target.closest('[data-portrait-view]').dataset.portraitView);
      if (event.target.closest('[data-portrait-cancel]')) window.X.clearPicks();
      if (event.target.closest('[data-portrait-add]')) window.X.addPicksToTray();
    });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.portrait-style')) closeStyle();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && $('.portrait-style[open]')) {
        event.preventDefault(); event.stopPropagation(); closeStyle(true);
      }
    }, true);
  });

  window.PoseWearPortrait = {keys, values, render, restoreFilters, syncFilters, selectionChanged, imageIcon};
})();
