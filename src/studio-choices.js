'use strict';
(() => {
  const studio = document.getElementById('studio');
  const panel = document.createElement('div');
  panel.id = 'studioChoicePanel'; panel.hidden = true;
  panel.setAttribute('role','listbox');
  document.body.append(panel);
  const controls = ['wbAR','wbN'].map(id => {
    const select = document.getElementById(id);
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.id = id + 'Trigger'; trigger.className = 'studio-choice-trigger';
    trigger.setAttribute('role','combobox'); trigger.setAttribute('aria-haspopup','listbox');
    trigger.setAttribute('aria-expanded','false'); trigger.setAttribute('aria-controls',panel.id);
    trigger.innerHTML = '<span></span><svg class="studio-choice-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';
    select.hidden = true; select.after(trigger);
    return {select,trigger};
  });
  let active = null, focused = 0;

  function sync() {
    for (const {select,trigger} of controls) {
      const option = select.selectedOptions[0];
      trigger.querySelector('span').textContent = select.id === 'wbAR' && select.value !== 'auto' ? select.value : option.textContent;
      trigger.setAttribute('aria-label',select.getAttribute('aria-label'));
      trigger.title = option.textContent;
      if(trigger.disabled!==select.disabled)trigger.disabled = select.disabled;
    }
    if (active && (!active.trigger.getClientRects().length || active.select.disabled || document.body.dataset.tab !== 'studio')) close(false);
  }

  function position() {
    if (!active) return;
    const margin = 12, gap = 8, rect = active.trigger.getBoundingClientRect();
    const above = Math.max(0,rect.top - margin - gap), below = Math.max(0,innerHeight - rect.bottom - margin - gap);
    panel.style.width = Math.min(active.select.id === 'wbAR' ? 220 : 160,innerWidth-margin*2) + 'px';
    panel.style.maxHeight = Math.max(44,Math.min(360,Math.max(above,below))) + 'px';
    const box = panel.getBoundingClientRect();
    const up = above >= box.height || above >= below;
    panel.style.left = Math.max(margin,Math.min(rect.left,innerWidth-box.width-margin)) + 'px';
    panel.style.top = Math.max(margin,Math.min(up ? rect.top-gap-box.height : rect.bottom+gap,innerHeight-box.height-margin)) + 'px';
  }

  function focusOption(index) {
    const options = [...panel.querySelectorAll('[role=option]')];
    focused = Math.max(0,Math.min(index,options.length-1));
    options.forEach((option,i)=>{option.tabIndex=i===focused?0:-1;});
    options[focused].focus({preventScroll:true});
    options[focused].scrollIntoView({block:'nearest'});
  }

  function makeOption(option,index) {
    const button = document.createElement('button');
    button.type = 'button'; button.setAttribute('role','option');
    button.dataset.value = option.value; button.dataset.index = index;
    button.setAttribute('aria-selected',String(option.selected));
    const icon = document.createElement('span'); icon.className = 'studio-choice-icon'; icon.setAttribute('aria-hidden','true');
    const shape = document.createElement('span'); shape.className = 'studio-choice-shape';
    if (active.select.id === 'wbAR') {
      const [width,height] = option.value === 'auto' ? [1,1] : option.value.split(':').map(Number);
      shape.style.width = 22*Math.min(1,width/height)+'px';
      shape.style.height = 22*Math.min(1,height/width)+'px';
      if(option.value==='auto')shape.classList.add('automatic');
    } else shape.classList.add('count');
    icon.append(shape);
    const label = document.createElement('span'); label.textContent = option.textContent;
    const check = document.createElement('span'); check.className = 'studio-choice-check'; check.textContent = '✓'; check.setAttribute('aria-hidden','true');
    button.append(icon,label,check); return button;
  }

  function open(control) {
    if(active===control)return close();
    close(false); active=control; sync();
    studio.querySelector('.studio-style').open=false;
    panel.dataset.control = control.select.id;
    panel.setAttribute('aria-label',control.select.getAttribute('aria-label'));
    panel.replaceChildren(...[...control.select.options].map(makeOption));
    panel.hidden=false; control.trigger.setAttribute('aria-expanded','true');
    position(); focusOption(control.select.selectedIndex);
  }

  function close(restoreFocus = true) {
    if (!active) return;
    const {trigger} = active; active = null;
    panel.hidden = true; trigger.setAttribute('aria-expanded','false');
    if(restoreFocus&&trigger.getClientRects().length)trigger.focus({preventScroll:true});
  }

  function choose(button) {
    const {select} = active;
    select.value = button.dataset.value;
    close();
    select.dispatchEvent(new Event('change',{bubbles:true}));
    sync();
  }

  for(const control of controls) {
    control.trigger.onclick = ()=>open(control);
    control.trigger.onkeydown = event=>{
      if(!['ArrowDown','ArrowUp','Enter',' '].includes(event.key))return;
      event.preventDefault();event.stopPropagation();open(control);
    };
    control.select.addEventListener('change',sync);
  }
  panel.onclick = event=>{const button=event.target.closest('[role=option]');if(button)choose(button);};
  panel.onkeydown = event=>{
    if(event.key==='Tab'){close();return;}
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    const last = panel.childElementCount-1;
    const target = {ArrowDown:Math.min(last,focused+1),ArrowUp:Math.max(0,focused-1),Home:0,End:last}[event.key];
    if(target!==undefined){event.preventDefault();event.stopPropagation();focusOption(target);return;}
    if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();choose(panel.children[focused]);}
    if(!event.ctrlKey&&!event.metaKey)event.stopPropagation();
  };
  document.addEventListener('keydown',event=>{if(active&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k')close();},true);
  document.addEventListener('pointerdown',event=>{if(active&&!panel.contains(event.target)&&!active.trigger.contains(event.target))close(false);});
  document.addEventListener('posewear:studio-change',sync);
  document.addEventListener('posewear:studio-preview',()=>close(false));
  new MutationObserver(()=>{sync();position();}).observe(studio,{subtree:true,attributes:true,attributeFilter:['open','disabled','data-view','data-result']});
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-tab']});
  new MutationObserver(()=>{close(false);sync();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  addEventListener('resize',()=>close());
  document.addEventListener('scroll',position,true);
  sync();
})();
