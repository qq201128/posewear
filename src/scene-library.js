'use strict';
(() => {
  const {esc, $} = window.PoseWearCatalog;
  const categories = ['室内', '室外', '自然', '影棚', '都市', '复古', '科幻', '梦幻', '商务', '生活', '节日'];
  const metadata = new WeakMap();
  const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
  const imageIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 5-6 4 4 3-3 5 6"/></svg>';

  function values(item) {
    if (metadata.has(item)) return metadata.get(item);
    const text = `${item.cat || ''} ${item.line || ''} ${item.ti || ''}`;
    // Display facets are derived from catalog labels; frozen metadata stays untouched.
    const matches = {
      室内: /室内|影棚|书斋|舞厅|酒店大堂|飞船走廊|酒馆/.test(text),
      室外: /室外|户外|城市|自然|街道|村街|四合院|水乡|回廊|悬崖|云台|竹林客栈/.test(text),
      自然: item.cat === '自然', 影棚: item.cat === '影棚', 都市: /城市|都市/.test(item.cat || ''),
      复古: /古典|近代|复古/.test(text), 科幻: /科幻/.test(text),
      梦幻: /奇幻与仙侠|梦幻/.test(text), 商务: /办公室|会议室|商务|酒店大堂/.test(text),
      生活: /居家|咖啡馆|图书馆|健身房|舞蹈室|生活/.test(text),
      节日: /节日|春节|新春|圣诞|万圣|庆典/.test(text),
    };
    const result = categories.filter(label => matches[label]);
    metadata.set(item, result);
    return result;
  }

  function chip(key, value, filters) {
    const active = (filters[key] || '') === value;
    const label = value || '全部';
    return `<button type="button" class="chip${active ? ' on' : ''}" data-k="${key}" data-v="${esc(value)}" aria-pressed="${active}">${esc(label)}</button>`;
  }

  function group(items, filters, key, label) {
    const choices = [...new Set(items.flatMap(item => key === 'ang' ? (item.angles || []).map(angle => angle.zh) : [item[key]]).filter(Boolean))];
    return `<div class="scene-extra-group" role="group" aria-label="${label}"><b>${label}</b>${['', ...choices].map(value => chip(key, value, filters)).join('')}</div>`;
  }

  function render(items, filters, sort) {
    const open = !!$('.scene-more')?.open;
    const active = ['cat', 'line', 'ang'].some(key => filters[key]);
    const pills = ['', ...categories].map(value => chip('sceneKind', value, filters)).join('');
    const groups = [['cat', '分类'], ['line', '系列'], ['ang', '机位']].map(([key, label]) => group(items, filters, key, label)).join('');
    return `<div class="scene-toolbar"><div class="scene-categories" role="group" aria-label="场景分类">${pills}</div>` +
      `<details class="scene-more${active ? ' active' : ''}"${open ? ' open' : ''}><summary>其他${chevron}</summary><div class="scene-more-pop">${groups}<button type="button" class="scene-clear" data-scene-clear>清空全部</button></div></details>` +
      `<div class="scene-sort"><select data-scene-sort aria-label="排序">${[['def','推荐排序'],['id','编号倒序'],['shuf','随机打乱'],['fav','收藏优先']].map(([value,label]) => `<option value="${value}"${sort === value ? ' selected' : ''}>${label}</option>`).join('')}</select>${chevron}</div></div>`;
  }

  function syncSort(sort) {
    const select = $('[data-scene-sort]');
    if (select) select.value = sort;
  }

  function closeMore(restoreFocus = false) {
    const more = $('.scene-more[open]');
    if (!more) return;
    more.open = false;
    if (restoreFocus) more.querySelector('summary').focus({preventScroll: true});
  }

  addEventListener('DOMContentLoaded', () => {
    $('#filters').addEventListener('change', event => {
      if (!event.target.matches('[data-scene-sort]')) return;
      $('#sort').value = event.target.value;
      $('#sort').dispatchEvent(new Event('change'));
    });
    document.addEventListener('click', event => {
      if (event.target.closest('[data-scene-clear]')) $('#clearAll').click();
    });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.scene-more')) closeMore();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && $('.scene-more[open]')) {
        event.preventDefault(); event.stopPropagation(); closeMore(true);
      }
    }, true);
  });

  window.PoseWearScene = {values, render, syncSort, imageIcon};
})();
