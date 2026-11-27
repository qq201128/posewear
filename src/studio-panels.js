'use strict';
(() => {
  const studio = document.getElementById('studio');
  const narrow = matchMedia('(max-width: 1023px)');
  const tabs = [...document.querySelectorAll('button[data-studio-view]')];
  const preview = document.getElementById('studioPreview');
  let wasStudio = document.body.classList.contains('studio');
  const popovers = [...studio.querySelectorAll('#studioReferences, .studio-style, details.adv, #studioRecent')];
  function sizePopovers() {
    const composerTop = document.getElementById('studioEditor').getBoundingClientRect().top;
    const headerBottom = document.getElementById('top').getBoundingClientRect().bottom;
    studio.style.setProperty('--studio-popover-height', `${Math.max(100, composerTop - headerBottom - 24)}px`);
  }
  new ResizeObserver(sizePopovers).observe(document.getElementById('studioEditor'));
  for (const popover of popovers) {
    popover.addEventListener('toggle', () => {
      if (popover.open) {
        sizePopovers();
        popovers.filter(other => other !== popover).forEach(other => { other.open = false; });
      }
    });
  }
  document.getElementById('studioRefsClose').addEventListener('click', () => closePopover(popovers[0]));
  document.getElementById('studioAdvancedClose').addEventListener('click', () => closePopover(popovers[2]));
  function closePopover(popover) {
    popover.open = false;
    popover.querySelector('summary').focus({preventScroll: true});
  }
  document.addEventListener('click', event => {
    if (event.target.closest('#pk, #cfg, #languageMenu, #themeMenu')) return;
    for (const popover of popovers) if (popover.open && !event.composedPath().includes(popover)) popover.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !document.getElementById('pk').hidden || !document.getElementById('cfg').hidden) return;
    const open = popovers.find(popover => popover.open);
    if (open) { event.preventDefault(); closePopover(open); }
  });

  function setView(view, focus = false) {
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
  narrow.addEventListener('change', () => setView('editor'));
  new MutationObserver(() => {
    const active = document.body.classList.contains('studio');
    if (active && !wasStudio) setView('editor');
    wasStudio = active;
  }).observe(document.body, {attributes: true, attributeFilter: ['class']});
  setView('editor');
})();
