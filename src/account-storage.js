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
  function openHistory(id = owner) {
    const name = id === 'guest' ? 'lk-studio' : 'lk-studio-user-' + id;
    if (!databases.has(name)) databases.set(name, new Promise((resolve, reject) => {
      const request = indexedDB.open(name, id === 'guest' ? 1 : 2);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('h')) request.result.createObjectStore('h', {keyPath: 't'});
        if (id !== 'guest' && !request.result.objectStoreNames.contains('historySync')) request.result.createObjectStore('historySync', {keyPath: 't'});
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {request.result.close(); databases.delete(name);};
        resolve(request.result);
      };
      request.onerror = () => {databases.delete(name); reject(request.error);};
      request.onblocked = () => {databases.delete(name); reject(new Error('生成记录数据库被其他页面占用'));};
    }));
    return databases.get(name);
  }
  window.PoseWearAccountStorage = {owner: () => owner, switchOwner, changed, openHistory,
    guest: () => owner === 'guest' ? snapshot() : readScope('guest')};
})();
