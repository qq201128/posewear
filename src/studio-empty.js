'use strict';
(() => {
  const studio = document.getElementById('studio');
  const editor = document.getElementById('studioEditor');
  const references = document.getElementById('studioReferences');
  const trigger = document.getElementById('studioEmptyReferences');
  const options = document.getElementById('studioOptions');
  const style = studio.querySelector('.studio-style');
  const generate = document.getElementById('wbGo');
  const prompt = document.getElementById('wbPrompt');
  const originalPlaceholder = prompt.placeholder;
  const stylePanel = document.createElement('div');
  stylePanel.className = 'studio-empty-style-panel';
  const styleChoices = document.getElementById('wbStyles');
  const moves = [
    [studio.querySelector('.composer-add'), editor],
    [document.getElementById('wbCfg'), editor],
    [studio.querySelector('.quick'), editor],
    [document.getElementById('studioBrowse'), studio.querySelector('.studio-head-act')],
    [options, stylePanel],
  ].map(([element, destination]) => ({element, destination, parent: element.parentNode, next: element.nextSibling}));
  let empty = false;
  const manageReferences = document.getElementById('studioManageReferences');

  function showReferences(event) {
    event.stopPropagation();
    style.open = false;
    references.open = !references.open;
  }
  trigger.addEventListener('click', showReferences);
  manageReferences.addEventListener('click', showReferences);
  references.addEventListener('toggle', () => trigger.setAttribute('aria-expanded', String(references.open)));

  function sync() {
    const next = document.body.classList.contains('studio') && studio.dataset.result !== 'true' &&
      document.getElementById('wbBoardCards').childElementCount === 0;
    if (next !== empty) {
      empty = next;
      document.body.classList.toggle('studio-empty', empty);
      trigger.hidden = !empty;
      references.open = options.open = style.open = false;
      if (empty) {
        style.append(stylePanel);
        stylePanel.append(styleChoices);
        moves.forEach(({element, destination}) => destination.append(element));
      } else {
        [...moves].reverse().forEach(({element, parent, next}) => parent.insertBefore(element, next?.parentNode === parent ? next : null));
        style.append(styleChoices);
        stylePanel.remove();
        prompt.placeholder = originalPlaceholder;
      }
    }
    if (!empty) return;
    const text = window.PWLocale.t('生成');
    const placeholder = window.PWLocale.t('描述你想要的画面...');
    if(prompt.placeholder!==placeholder)prompt.placeholder = placeholder;
    if (!generate.classList.contains('run') && generate.textContent !== text) generate.textContent = text;
    const provider = document.getElementById('wbProv').textContent;
    if(document.getElementById('wbCfg').title!==provider)document.getElementById('wbCfg').title = provider;
  }
  new MutationObserver(sync).observe(document.body, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(sync).observe(studio, {attributes: true, attributeFilter: ['data-result']});
  new MutationObserver(sync).observe(document.getElementById('wbBoardCards'), {childList: true});
  new MutationObserver(sync).observe(generate, {childList: true});
  new MutationObserver(sync).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  document.addEventListener('click', event => {
    if (!empty) return;
    if (event.target.closest('#studioChoicePanel')) return;
    if (trigger.contains(event.target)) return;
    if (!event.composedPath().includes(references)) references.open = false;
    if (!event.composedPath().includes(style)) style.open = false;
  });
  document.addEventListener('keydown', event => {
    if (!empty || event.key !== 'Escape') return;
    if (style.open) { style.open = false; style.querySelector('summary').focus({preventScroll: true}); }
    else if (trigger.getAttribute('aria-expanded') === 'true') trigger.focus({preventScroll: true});
  });
  sync();
})();
