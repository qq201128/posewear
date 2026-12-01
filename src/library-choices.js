'use strict';
(() => {
  const filters = document.getElementById('filters');
  const panel = document.createElement('div');
  panel.id = 'libraryChoicePanel'; panel.hidden = true;
  panel.setAttribute('role', 'listbox');
  document.body.append(panel);
  const controls = new Map();
  let active = null, focused = 0;

  function close(restoreFocus = false) {
    if (!active) return;
    const {trigger} = active; active = null;
    panel.hidden = true; trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && trigger.isConnected && trigger.getClientRects().length) trigger.focus({preventScroll: true});
  }

  function sync() {
    for (const [select] of controls) if (!select.isConnected) controls.delete(select);
    for (const select of document.querySelectorAll('#sort,#filters select')) {
      if (!controls.has(select)) enhance(select);
      const {trigger} = controls.get(select);
      const label = select.selectedOptions[0]?.textContent || '';
      if (trigger.firstElementChild.textContent !== label) trigger.firstElementChild.textContent = label;
      trigger.setAttribute('aria-label', select.getAttribute('aria-label'));
      trigger.title = label; trigger.disabled = select.disabled; trigger.hidden = select.hidden;
    }
    if (active && (!active.select.isConnected || !active.trigger.getClientRects().length || active.select.disabled)) close();
  }

  function enhance(select) {
    const trigger = document.createElement('button');
    const key = select.id || select.dataset.portraitFilter || (select.hasAttribute('data-portrait-sort') ? 'portrait-sort' : select.hasAttribute('data-portrait-order') ? 'portrait-order' : 'scene-sort');
    trigger.type = 'button'; trigger.className = 'library-choice'; trigger.dataset.libraryChoice = key;
    trigger.setAttribute('role', 'combobox'); trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', panel.id);
    trigger.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
    select.classList.add('library-choice-native');
    select.parentElement.classList.add('has-library-choice'); select.after(trigger);
    const control = {select, trigger}; controls.set(select, control);
    trigger.onclick = () => open(control);
    trigger.onkeydown = event => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      open(control);
    };
  }

  function position() {
    if (!active) return;
    const margin = 12, gap = 6, rect = active.trigger.getBoundingClientRect();
    const above = rect.top - margin - gap, below = innerHeight - rect.bottom - margin - gap;
    panel.style.minWidth = Math.min(Math.max(180, rect.width), innerWidth - margin * 2) + 'px';
    panel.style.maxWidth = innerWidth - margin * 2 + 'px';
    panel.style.maxHeight = Math.max(44, Math.min(320, Math.max(above, below))) + 'px';
    const box = panel.getBoundingClientRect();
    const up = below < box.height && above > below;
    panel.style.left = Math.max(margin, Math.min(rect.left, innerWidth - box.width - margin)) + 'px';
    panel.style.top = Math.max(margin, Math.min(up ? rect.top - gap - box.height : rect.bottom + gap, innerHeight - box.height - margin)) + 'px';
  }

  function focusOption(index) {
    const options = [...panel.children];
    focused = Math.max(0, Math.min(index, options.length - 1));
    options.forEach((option, i) => { option.tabIndex = i === focused ? 0 : -1; });
    options[focused]?.focus({preventScroll: true});
    options[focused]?.scrollIntoView({block: 'nearest'});
  }

  function open(control) {
    if (active === control) return close(true);
    close(); sync(); active = control;
    for (const more of filters.querySelectorAll('details[open]')) more.open = false;
    const options = [...control.select.options].filter(option => !option.hidden && !option.disabled);
    panel.replaceChildren(...options.map(option => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.value = option.value;
      button.setAttribute('role', 'option'); button.setAttribute('aria-selected', String(option.selected));
      const label = document.createElement('span');
      label.textContent = option.value === '' && control.select.hasAttribute('data-portrait-filter') ? window.PWLocale.t('全部') : option.textContent;
      const check = document.createElement('span'); check.textContent = '✓'; check.setAttribute('aria-hidden', 'true');
      button.append(label, check); return button;
    }));
    panel.setAttribute('aria-label', control.select.getAttribute('aria-label'));
    panel.hidden = false; control.trigger.setAttribute('aria-expanded', 'true');
    position(); focusOption(options.findIndex(option => option.selected));
  }

  function choose(button) {
    const {select, trigger} = active;
    const key = trigger.dataset.libraryChoice;
    select.value = button.dataset.value; close();
    select.dispatchEvent(new Event('change', {bubbles: true}));
    sync();
    // Filtering may replace the whole toolbar; focus the new instance of the same control.
    const next = [...controls.values()].find(control => control.trigger.dataset.libraryChoice === key);
    next?.trigger.focus({preventScroll: true});
  }

  panel.onclick = event => { const button = event.target.closest('[role=option]'); if (button) choose(button); };
  panel.onkeydown = event => {
    if (event.key === 'Tab') { close(true); return; }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    const last = panel.childElementCount - 1;
    const target = {ArrowDown: Math.min(last, focused + 1), ArrowUp: Math.max(0, focused - 1), Home: 0, End: last}[event.key];
    if (target !== undefined) { event.preventDefault(); event.stopPropagation(); focusOption(target); return; }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); choose(panel.children[focused]); return; }
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
  };
  document.addEventListener('change', event => { if (controls.has(event.target)) sync(); });
  document.addEventListener('pointerdown', event => {
    if (active && !panel.contains(event.target) && !active.trigger.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (active && !panel.contains(event.target) && event.target !== active.trigger) close();
  });
  document.addEventListener('keydown', event => {
    if (active && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') close(true);
  }, true);
  new MutationObserver(sync).observe(filters, {childList: true});
  new MutationObserver(() => { close(); sync(); }).observe(document.body, {attributes: true, attributeFilter: ['data-tab']});
  new MutationObserver(() => { close(); requestAnimationFrame(sync); }).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  addEventListener('resize', () => close(true));
  document.addEventListener('scroll', () => {
    if (!active) return;
    if (active.trigger.getBoundingClientRect().bottom < 0) close(); else position();
  }, true);
  window.PoseWearLibraryChoices = {sync};
  sync();
})();
