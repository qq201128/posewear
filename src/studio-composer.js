'use strict';
(() => {
  const $ = selector => document.querySelector(selector);
  const INLINE_HEIGHT_LIMIT = 232, VIEWPORT_EDITOR_SHARE = .24;
  const prompt = $('#wbPrompt'), editor = $('#studioEditor'), dialog = $('#studioPromptDialog');
  const marker = document.createComment('studio prompt position');
  prompt.before(marker);
  let frame = 0, width = 0;

  function resize() {
    frame = 0;
    const count = Array.from(prompt.value).length.toLocaleString(document.documentElement.lang);
    for (const output of document.querySelectorAll('[data-prompt-count]')) output.textContent = count;
    if (!dialog.hidden || !prompt.getClientRects().length) return;
    const scroll = prompt.scrollTop;
    const minimum = parseFloat(getComputedStyle(prompt).minHeight);
    const maximum = Math.max(minimum, Math.min(INLINE_HEIGHT_LIMIT, innerHeight * VIEWPORT_EDITOR_SHARE));
    prompt.style.height = '0px';
    const height = Math.min(maximum, Math.max(minimum, prompt.scrollHeight));
    prompt.style.height = height + 'px';
    prompt.style.overflowY = prompt.scrollHeight > height + 1 ? 'auto' : 'hidden';
    prompt.scrollTop = scroll;
  }
  function schedule() {if (!frame) frame = requestAnimationFrame(resize);}

  function close() {
    if (dialog.hidden) return;
    marker.after(prompt);
    prompt.setAttribute('aria-labelledby', 'studioPromptLabel');
    APP.closeDialog(dialog);
    schedule();
  }
  $('#studioPromptExpand').onclick = () => {
    for (const menu of editor.querySelectorAll('details[open]')) menu.open = false;
    const start = prompt.selectionStart, end = prompt.selectionEnd;
    $('#studioPromptDialogBody').append(prompt);
    prompt.setAttribute('aria-labelledby', 'studioPromptDialogTitle');
    prompt.style.height = ''; prompt.style.overflowY = 'auto';
    APP.openDialog(dialog, prompt, $('#studioPromptExpand'));
    prompt.setSelectionRange(start, end);
    schedule();
  };
  $('#studioPromptClose').onclick = $('#studioPromptDone').onclick = close;
  dialog.onclick = event => {if (event.target === dialog) close();};
  document.addEventListener('keydown', event => {
    if (dialog.hidden) return;
    if (event.key === 'Escape') {event.preventDefault(); event.stopImmediatePropagation(); close();}
    else if (event.key === 'Tab') APP.trapTab(event, dialog);
  }, true);
  prompt.addEventListener('input', schedule);
  document.addEventListener('posewear:studio-prompt', schedule);
  document.addEventListener('posewear:studio-change', schedule);
  addEventListener('resize', schedule);
  addEventListener('pw:adult-access', event => {if (!event.detail.enabled) close();});
  new ResizeObserver(entries => {
    const next = entries[0].contentRect.width;
    if (Math.abs(width - next) > 1) {width = next; schedule();}
  }).observe(editor);
  new MutationObserver(() => {
    if (document.body.dataset.tab !== 'studio') close();
    schedule();
  }).observe(document.body, {attributes:true, attributeFilter:['data-tab','class']});
  new MutationObserver(schedule).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
  schedule();
})();
