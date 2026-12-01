'use strict';
(() => {
  const {esc, $} = window.PoseWearCatalog;
  const imageIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 5-6 4 4 3-3 5 6"/></svg>';
  const moreIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';

  const validTime = timestamp => Number.isFinite(timestamp) && timestamp > 0 && Number.isFinite(new Date(timestamp).getTime());

  function timeLabel(timestamp) {
    if (!validTime(timestamp)) return window.PWLocale.t('更早');
    const date = new Date(timestamp);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const locale = document.documentElement.lang;
    const clock = new Intl.DateTimeFormat(locale, {hour: '2-digit', minute: '2-digit', hour12: false}).format(date);
    const relative = date >= today ? '今天' : date >= yesterday ? '昨天' : '';
    if (relative) return `${window.PWLocale.t(relative)} ${clock}`;
    return new Intl.DateTimeFormat(locale, {year: 'numeric', month: '2-digit', day: '2-digit'}).format(date) + ` ${clock}`;
  }

  function footer({timestamp, favorite, selected, description}) {
    const valid = validTime(timestamp);
    return `<div class="info recent-info"><span class="recent-kind">${imageIcon}<span>参考图</span></span>` +
      `<span class="sub" hidden>${esc(description)}</span><time data-recent-time="${valid ? timestamp : ''}"${valid ? ` datetime="${new Date(timestamp).toISOString()}"` : ''} translate="no">${esc(timeLabel(timestamp))}</time>` +
      `<details class="recent-menu" name="recent-card-menu"><summary aria-label="更多操作" title="更多操作">${moreIcon}</summary>` +
      `<div class="recent-menu-panel"><button type="button" data-a="open">查看详情</button><button type="button" data-a="copy">复制提示词</button>` +
      `<button type="button" data-a="fav" aria-pressed="${favorite}">${favorite ? '取消收藏' : '收藏'}</button>` +
      `<button type="button" data-a="sel" aria-pressed="${selected}">${selected ? '移出参考篮' : '加入参考篮'}</button>` +
      '<button type="button" data-a="unrec">从记录中移除</button></div></details></div>';
  }

  function closeMenus(restoreFocus = false) {
    for (const menu of document.querySelectorAll('.recent-menu[open]')) {
      menu.open = false;
      if (restoreFocus) menu.querySelector('summary').focus({preventScroll: true});
    }
  }

  addEventListener('DOMContentLoaded', () => {
    $('#recentActions').append($('#clrRec'));
    function syncShell() {
      const active = document.body.dataset.tab === 'recent';
      if (active) {
        $('#collectionTitle').textContent = $('#shellPage').textContent = '最近';
        $('#personalLabel').textContent = '我的';
      } else closeMenus();
    }
    new MutationObserver(syncShell).observe(document.body, {attributes: true, attributeFilter: ['data-tab']});
    syncShell();
    new MutationObserver(() => {
      document.querySelectorAll('[data-recent-time]').forEach(el => {
        el.textContent = timeLabel(Number(el.dataset.recentTime));
      });
    }).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.recent-menu')) closeMenus();
    });
    $('#grid').addEventListener('focusout', event => {
      const menu = event.target.closest('.recent-menu');
      if (menu && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
    $('#grid').addEventListener('click', event => {
      if (event.target.closest('.recent-menu [data-a]')) closeMenus();
    }, true);
    $('#grid').addEventListener('click', event => {
      const action = event.target.closest('.recent-menu [data-a]');
      if (!action || !['fav', 'sel', 'copy'].includes(action.dataset.a)) return;
      const key = action.closest('.card').dataset.k;
      $(`#grid .card[data-k="${CSS.escape(key)}"] .recent-menu summary`)?.focus({preventScroll: true});
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.querySelector('.recent-menu[open]')) {
        event.preventDefault(); event.stopPropagation(); closeMenus(true);
      }
    }, true);
  });

  window.PoseWearRecent = {footer, timeLabel};
})();
