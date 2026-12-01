'use strict';
(() => {
  const {esc, $} = window.PoseWearCatalog;
  const groups = [
    ['all', '全部', null], ['people', '人物', ['portrait','expr','hair']],
    ['clothing', '服饰', ['costume','anime','dyn']], ['poses', '姿势', ['pose','depth']],
    ['environment', '环境与物件', ['scene','light','prop','furn']],
  ];
  const svg = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  const icons = {
    image: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 5-6 4 4 3-3 5 6"/>'),
    clothing: svg('<path d="M10 5a2 2 0 1 1 3 1.7c-.7.4-1 1-1 1.8V10L3 17v3h18v-3l-9-7"/>'),
    pose: svg('<circle cx="12" cy="5" r="3"/><path d="M10 9h4l3 7-3 2-2-5-2 8-4-2 3-10Z"/>'),
  };

  function matches(item, group) {
    return !group || group === 'all' || !!groups.find(([key]) => key === group)?.[2]?.includes(item.type);
  }

  function sync(items, selected = 'all') {
    const tabs = $('#favoritesTabs');
    tabs.hidden = !items.length;
    $('#exp').disabled = $('#clrFav').disabled = !items.length;
    if (!tabs.children.length) {
      tabs.innerHTML = groups.map(([key, label]) => `<button type="button" data-favorite-group="${key}" aria-pressed="false"><span>${label}</span> <span data-favorite-count>(${0})</span></button>`).join('');
    }
    for (const button of tabs.querySelectorAll('button')) {
      const group = button.dataset.favoriteGroup;
      const count = items.filter(item => matches(item, group)).length;
      const active = group === selected;
      button.hidden = group !== 'all' && !count && !active;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
      button.querySelector('[data-favorite-count]').textContent = String(count);
    }
  }

  function card({item, label, image, description, selected, delay}) {
    const kind = ['costume', 'anime', 'dyn'].includes(item.type) ? 'clothing'
      : ['pose', 'depth'].includes(item.type) ? 'pose' : 'image';
    const category = ['scene', 'light', 'prop', 'furn'].includes(item.type) ? 'environment' : kind;
    const selectLabel = selected ? '移出参考篮' : '加入参考篮';
    const referrer = item.type === 'depth' ? item.ref || 'no-referrer' : item.ref;
    const sourceLink = item.type === 'depth' ? `<a class="miss" href="${esc(item.site)}" target="_blank" rel="noopener">请前往原站查看</a>` : '';
    return `<article class="card favorite-card${selected ? ' sel' : ''}" data-k="${esc(item.k)}" style="animation-delay:${delay || 0}ms">` +
      `<div class="ph ${item.type === 'depth' ? 'depth' : ''}" data-a="open"><img loading="lazy" decoding="async" src="${esc(image)}" alt="${esc(label)}" width="450" height="300" draggable="false"${referrer ? ` referrerpolicy="${esc(referrer)}"` : ''}>` +
      `${sourceLink}<button type="button" class="phk" data-a="open" aria-label="${esc(label)}"></button></div>` +
      `<button type="button" class="favorite-heart on" data-a="fav" title="取消收藏" aria-label="取消收藏" aria-pressed="true">${svg('<path d="M12 21S2 15 2 8.5a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3C22 15 12 21 12 21Z"/>')}</button>` +
      `<div class="info"><span class="favorite-kind ${category}">${icons[kind]}</span><h3 title="${esc(label)}">${esc(label)}</h3><span class="sub" hidden>${esc(description)}</span>` +
      `<details class="favorite-menu" name="favorite-card-menu"><summary aria-label="更多操作" title="更多操作">${svg('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>')}</summary>` +
      `<div class="favorite-menu-panel"><button type="button" data-a="open">查看详情</button><button type="button" data-a="copy">复制提示词</button>` +
      `<button type="button" data-a="sel" aria-pressed="${selected}">${selectLabel}</button><button type="button" data-a="fav">取消收藏</button></div></details></div></article>`;
  }

  function closeMenus(restoreFocus = false) {
    for (const menu of document.querySelectorAll('.favorite-menu[open]')) {
      menu.open = false;
      if (restoreFocus) menu.querySelector('summary').focus({preventScroll: true});
    }
  }

  addEventListener('DOMContentLoaded', () => {
    $('#favoritesActions').append($('#favTools'));
    function syncShell() {
      const active = document.body.dataset.tab === 'fav';
      if (!active) $('#favoritesTabs').hidden = true;
      if (active) {
        $('#collectionTitle').textContent = '收藏';
        $('#personalLabel').textContent = '我的';
        $('#shellPage').textContent = '收藏';
      } else closeMenus();
    }
    new MutationObserver(syncShell).observe(document.body, {attributes: true, attributeFilter: ['data-tab']});
    syncShell();
    const syncLocale = () => {
      $('#favoriteLocale').textContent = {zh: '中文', en: 'English', ja: '日本語', vi: 'Tiếng Việt'}[$('#uiLocale').value];
    };
    new MutationObserver(syncLocale).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
    syncLocale();
    $('#favoritesTabs').addEventListener('click', event => {
      const button = event.target.closest('[data-favorite-group]');
      if (!button) return;
      window.APP.st.f.favoriteGroup = button.dataset.favoriteGroup;
      window.APP.apply();
    });
    document.addEventListener('click', event => {
      if (event.target.closest('[data-favorite-import]')) $('#impF').click();
    });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.favorite-menu')) closeMenus();
    });
    $('#grid').addEventListener('focusout', event => {
      const menu = event.target.closest('.favorite-menu');
      if (menu && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
    $('#grid').addEventListener('click', event => {
      if (event.target.closest('.favorite-menu [data-a]')) closeMenus();
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !$('.favorite-menu[open]')) return;
      event.preventDefault(); event.stopImmediatePropagation(); closeMenus(true);
    }, true);
  });

  window.PoseWearFavorites = {matches, sync, card};
})();
