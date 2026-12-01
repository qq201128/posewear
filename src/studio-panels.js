'use strict';
(() => {
  const studio = document.getElementById('studio');
  const narrow = matchMedia('(max-width: 1023px)');
  const tabs = [...document.querySelectorAll('button[data-studio-view]')];
  const preview = document.getElementById('studioPreview');
  const options = document.getElementById('studioOptions');
  const optionsBody = document.getElementById('studioOptionsBody');
  const editor = document.getElementById('studioEditor');
  // Move the existing controls so their state and event handlers stay shared.
  for (const selector of ['#wbCfg', '.quick', '.prompt-panel > .sh', '.prompt-tools', 'details.adv']) {
    optionsBody.append(studio.querySelector(selector));
  }
  const referencePanel = studio.querySelector('.reference-panel');
  referencePanel.querySelector('.reference-panel-head').after(studio.querySelector('.composer-add'));
  referencePanel.append(document.getElementById('studioBrowse'), document.getElementById('wbClearAll'));
  let wasStudio = document.body.classList.contains('studio');
  let referenceOpener = null;
  const popovers = [document.getElementById('studioReferences'), options, document.getElementById('studioRecent')];
  function sizePopovers() {
    const composerTop = Math.min(innerHeight,document.getElementById('studioEditor').getBoundingClientRect().top);
    const header = document.getElementById('top').getBoundingClientRect();
    const headerBottom = Math.max(header.height,header.bottom);
    studio.style.setProperty('--studio-popover-height', `${Math.max(100, composerTop - headerBottom - 24)}px`);
  }
  new ResizeObserver(sizePopovers).observe(document.getElementById('studioEditor'));
  studio.addEventListener('click',event=>{if(event.target.closest('#studioReferences > summary,#studioOptions > summary'))sizePopovers();},true);
  addEventListener('scroll',()=>{if(popovers.some(popover=>popover.open))sizePopovers();},{passive:true});
  for (const popover of popovers) {
    popover.addEventListener('toggle', () => {
      if (popover.id === 'studioReferences') document.getElementById('studioBoardAdd').setAttribute('aria-expanded', String(popover.open));
      if (popover.open) {
        sizePopovers();
        popovers.filter(other => other !== popover).forEach(other => { other.open = false; });
      }
    });
  }
  document.getElementById('studioRefsClose').addEventListener('click', () => closePopover(popovers[0]));
  document.getElementById('studioOptionsClose').addEventListener('click', () => closePopover(options));
  document.getElementById('studioAdvancedClose').addEventListener('click', () => {
    studio.querySelector('details.adv').open = false;
    if (options.closest('.studio-style')) closePopover(options);
    else studio.querySelector('details.adv > summary').focus({preventScroll: true});
  });
  function closePopover(popover) {
    popover.open = false;
    const style = popover.closest('details.studio-style');
    if (style) style.open = false;
    const referenceTrigger = referenceOpener?.isConnected && referenceOpener.getClientRects().length ? referenceOpener : popover.querySelector('summary');
    const trigger = popover.id === 'studioReferences'
      ? document.body.classList.contains('studio-empty') ? document.getElementById('studioEmptyReferences') : referenceTrigger
      : (style || popover).querySelector('summary');
    (trigger.getClientRects().length ? trigger : studio.querySelector('.studio-style > summary')).focus({preventScroll: true});
  }
  document.addEventListener('click', event => {
    const add = event.target.closest('[data-board-add]');
    if (add && studio.contains(add)) {
      referenceOpener = add;
      const references = popovers[0];
      references.open = !references.open;
      sizePopovers();
      if (references.open) referencePanel.querySelector('.composer-add button').focus({preventScroll: true});
      return;
    }
    if (event.target.closest('#studioReferences > summary')) referenceOpener = popovers[0].querySelector('summary');
    if (event.target.closest('#pk, #cfg, #languageMenu, #themeMenu, #studioChoicePanel')) return;
    for (const popover of popovers) if (popover.open && !event.composedPath().includes(popover)) popover.open = false;
    for (const menu of studio.querySelectorAll('.board-menu[open]')) if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('#studioChoicePanel:not([hidden]),[role=dialog]:not([hidden])')) return;
    const open = popovers.find(popover => popover.open);
    if (open) { event.preventDefault(); event.stopImmediatePropagation(); closePopover(open); return; }
    const menu = studio.querySelector('.board-menu[open]');
    if (menu) { event.preventDefault(); event.stopImmediatePropagation(); closePopover(menu); }
  }, true);

  function setView(view, focus = false) {
    if (view === 'editor' && narrow.matches && studio.dataset.result === 'true') {
      document.getElementById('wbResultAdd').click();
      return;
    }
    popovers.forEach(popover => { popover.open = false; });
    studio.dataset.view = view;
    for (const tab of tabs) {
      const selected = tab.dataset.studioView === view;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    if (!narrow.matches || !focus) return;
    if (view === 'preview') preview.focus({preventScroll: true});
    studio.scrollIntoView({block: 'start', behavior: 'instant'});
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => setView(tab.dataset.studioView));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs.find(item => item !== tab);
      setView(next.dataset.studioView);
      next.focus();
    });
  });
  document.addEventListener('posewear:studio-preview', () => setView('preview', true));
  document.addEventListener('posewear:studio-edit', () => {
    setView('editor');
    document.getElementById('wbPrompt').focus({preventScroll: true});
  });
  narrow.addEventListener('change', () => setView('editor'));
  new MutationObserver(() => {
    const active = document.body.classList.contains('studio');
    if (active && !wasStudio) setView('editor');
    wasStudio = active;
  }).observe(document.body, {attributes: true, attributeFilter: ['class']});
  setView('editor');
})();
