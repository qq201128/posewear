'use strict';
(() => {
  const keys = ['fav','sel','ang','rec','recT','adult','ageOk','ageConfirmedAt','lang','tl','copyRefs','theme','pwUiLocale',
    'wbCfg','wbSel','wbDraft','wbMode','wbChar','wbCharTxt','wbStyle','wbBm','wbPl','wbKeepBg','wbN','wbAR','wbNeutral','trayDraft'];
  const prefix = 'pwAccountScope:';
  let owner = localStorage.getItem('pwAccountOwner') || 'guest';
  const readScope = id => JSON.parse(localStorage.getItem(prefix + id) || 'null');
  function snapshot() {
    const values = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
    if (owner !== 'guest' && values.wbCfg) {
      const config = JSON.parse(values.wbCfg);
      delete config.key;
      values.wbCfg = JSON.stringify(config);
    }
    return values;
  }
  function persist() { localStorage.setItem(prefix + owner, JSON.stringify(snapshot())); }
  function restore(values) {
    for (const key of keys) {
      const value = values?.[key];
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
  function switchOwner(next = 'guest') {
    if (owner === next) return;
    persist();
    restore(readScope(next));
    owner = next;
    localStorage.setItem('pwAccountOwner', owner);
  }
  function changed(key) {
    if (!keys.includes(key)) return;
    persist();
    dispatchEvent(new CustomEvent('pw:local-change', {detail: {key}}));
  }
  // Keep the current local scope stable during session checks; flipping the shared owner
  // on every reload would make signed-in tabs repeatedly reload each other.
  persist();
  const databases = new Map();
  function openHistory() {
    const name = owner === 'guest' ? 'lk-studio' : 'lk-studio-user-' + owner;
    if (!databases.has(name)) databases.set(name, new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('h', {keyPath: 't'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {databases.delete(name); reject(request.error);};
      request.onblocked = () => {databases.delete(name); reject(new Error('生成记录数据库被其他页面占用'));};
    }));
    return databases.get(name);
  }
  window.PoseWearAccountStorage = {owner: () => owner, switchOwner, changed, openHistory,
    guest: () => owner === 'guest' ? snapshot() : readScope('guest')};
})();
