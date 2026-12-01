'use strict';
(() => {
  const {esc, LABELS, PFX} = window.PoseWearCatalog;
  const narrow = matchMedia('(max-width: 1023px)');
  const imageIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 4 4 3-3 4 4"/></svg>';

  function footer({item, label, favorite, selected}) {
    const tags = item.type === 'costume' ? PoseWearCostume.values(item, 'garment').slice(0, 2) : [LABELS[item.type], item.cat].filter(Boolean);
    return `<div class="mobile-card-info"><h3 title="${esc(label)}">${esc(label)}</h3><div class="mobile-card-bottom"><div class="mobile-card-tags">${tags.map(tag=>`<span>${esc(tag)}</span>`).join('')}</div>` +
      `<button type="button" data-mobile-action="fav" class="mobile-card-favorite${favorite ? ' on' : ''}" aria-label="${favorite ? '取消收藏' : '收藏'}" aria-pressed="${favorite}">${PoseWearCostume.star}</button>` +
      `<details class="mobile-card-menu" name="mobile-card-menu"><summary aria-label="更多操作" title="更多操作">⋮</summary><div><button type="button" data-mobile-action="open">查看详情</button><button type="button" data-mobile-action="sel">${selected ? '移出参考篮' : '加入参考篮'}</button><button type="button" data-mobile-action="copy">复制提示词</button></div></details></div></div>`;
  }
  function count(item) {
    return `<span class="mobile-card-count">${imageIcon}<span>${item.angles?.length || 1}</span></span>`;
  }
  function chips({items, key, value, read}) {
    const counts = new Map();
    for (const item of items) for (const tag of read(item, key)) counts.set(tag, (counts.get(tag) || 0) + 1);
    const entries = [...counts].sort((a,b)=>b[1]-a[1]);
    return [{tag:'', text:'全部'}, ...entries.map(([tag])=>({tag,text:tag}))].map(({tag,text})=>
      `<button type="button" class="mobile-chip${(value || '') === tag ? ' on' : ''}" data-k="${key}" data-v="${esc(tag)}" aria-pressed="${(value || '') === tag}">${esc(text)}</button>`).join('');
  }
  function filters({items, tab, selected, fields, sort, read}) {
    const key = tab === 'costume' ? 'garment' : fields[0]?.[0];
    if (!key) return '';
    const categories = chips({items,key,value:selected[key],read});
    const facets = fields.filter(([name])=>name!==key).slice(0,3).map(([name,label])=>
      `<details class="mobile-facet" data-mobile-facet="${name}" name="mobile-facet"><summary>${esc(label)}<span aria-hidden="true">⌄</span></summary><div>${chips({items,key:name,value:selected[name],read})}</div></details>`).join('');
    const sorts = [['def','推荐'],['id','最新'],['fav','收藏']].map(([value,label])=>
      `<button type="button" data-mobile-sort="${value}" class="${sort===value ? 'on' : ''}" aria-pressed="${sort===value}">${label}</button>`).join('');
    return `<div class="mobile-library-controls"><div class="mobile-category-row"><div class="mobile-categories" data-filter="${key}" role="group" aria-label="素材分类">${categories}</div><button type="button" class="mobile-more" data-mobile-more aria-label="更多筛选" aria-controls="filters" aria-expanded="false">⌄</button></div>` +
      `<div class="mobile-library-sort"><div class="mobile-sorts" role="group" aria-label="排序">${sorts}</div><div class="mobile-facets">${facets}</div><button type="button" class="mobile-grid-toggle" aria-label="切换网格与列表" aria-pressed="${document.body.dataset.mobileList !== 'true'}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></button></div></div>`;
  }
  document.addEventListener('click', event => {
    const toggle = event.target.closest('.mobile-grid-toggle');
    if (toggle) {
      const list = document.body.dataset.mobileList !== 'true';
      document.body.dataset.mobileList = String(list);
      toggle.setAttribute('aria-pressed', String(!list));
    }
  });
  document.addEventListener('pointerdown',event=>{
    for (const menu of document.querySelectorAll('.mobile-card-menu[open],.mobile-facet[open]')) if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const menu = document.querySelector('.mobile-card-menu[open],.mobile-facet[open]');
    if (!menu) return;
    event.preventDefault(); event.stopPropagation(); menu.open = false;
    menu.querySelector('summary').focus({preventScroll:true});
  });
  window.PoseWearMobileLibrary = {footer,count,filters,narrow,isLibrary:tab=>Object.hasOwn(PFX,tab)};
  addEventListener('DOMContentLoaded', () => {
    const sync = () => {
      document.body.classList.toggle('mobile-library', Object.hasOwn(PFX,document.body.dataset.tab));
      const badge = document.getElementById('trayFabN');
      badge.dataset.before = window.PWLocale.t('已选'); badge.dataset.after = window.PWLocale.t('项');
      const tab=document.body.dataset.tab;
      document.getElementById('libraryLabel').dataset.mobileLabel=window.PWLocale.t(Object.hasOwn(PFX,tab) ? PoseWearCatalog.TNAME[tab] : '素材库');
    };
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-tab']});
    new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    narrow.addEventListener('change',()=>{window.APP.refreshFilters();window.APP.refreshTray();});
    sync(); window.APP.refreshTray();
  });
})();
