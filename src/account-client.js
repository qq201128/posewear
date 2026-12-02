'use strict';
(() => {
  const store = window.PoseWearAccountStorage, sync = window.PoseWearAccountSync;
  const listeners = new Set();
  let user = null, status = 'loading', syncStatus = 'idle', error = '', stateRevision = 0, configRevision = 0;
  let configMeta = null, epoch = 0, generation = 0, applying = false, timer, inFlight = false, conflict = null;
  let adultEnabled = false;
  const authErrors = {
    INVALID_USERNAME_OR_PASSWORD: '用户名或密码错误', USERNAME_IS_ALREADY_TAKEN: '该用户名已被使用',
    INVALID_PASSWORD: '原密码不正确', USERNAME_TOO_SHORT: '用户名至少需要 3 位',
    INVALID_USERNAME: '用户名只能包含英文字母、数字、下划线和点',
  };
  const pendingKey = () => 'pwAccountPending:' + user.id;
  const revisionKey = () => 'pwAccountRevision:' + user.id;
  const canUseAdult = () => status === 'ready' && user?.adultAccess?.status === 'approved' && adultEnabled;
  const getSnapshot = () => ({user, status, syncStatus, error, configMeta, canUseAdult: canUseAdult(),
    importAvailable: !!user && !localStorage.getItem('pwAccountImported:' + user.id)});
  const emit = () => {
    window.APP?.setAdultAccess?.(canUseAdult());
    for (const listener of listeners) listener(getSnapshot());
  };
  async function request(path, body, method = body === undefined ? 'GET' : 'POST') {
    let response;
    try {response = await fetch(path, {method, credentials: 'same-origin', cache: 'no-store',
      headers: {'content-type': 'application/json'}, ...(body === undefined ? {} : {body: JSON.stringify(body)})});}
    catch (failure) {adultEnabled = false; emit(); throw failure;}
    let data;
    try {data = await response.json();} catch {adultEnabled = false; emit(); throw new Error('账号服务返回了无效数据');}
    if (!response.ok || data.code !== 0) {
      if (response.status === 401 || response.status === 403 || response.status >= 500) {adultEnabled = false; emit();}
      const failure = new Error(authErrors[data.code] || data.msg || data.error?.message || data.message || '账号请求失败');
      failure.status = response.status;
      throw failure;
    }
    return data.data;
  }
  function project(state, config) {
    applying = true;
    try {
      if (state) sync.apply(state); else sync.hydrateUI();
      if (config) window.WB?.applyConfig(config);
      else window.WB?.applyConfig(window.PoseWearCatalog.readLS('wbCfg') || {});
    } finally {applying = false;}
  }
  function resetIdentity(next) {
    adultEnabled = false;
    epoch++;
    clearTimeout(timer);
    window.WB?.stop();
    user = next;
    store.switchOwner(next?.id || 'guest');
    window.PoseWearHistorySync?.reset(next?.id || null);
    window.APP?.resetAccountWorkspace?.();
    window.WB?.resetAccount?.();
    window.HIS?.resetAccount?.();
    window.PoseWearUserMaterials?.reset(next?.id || null);
    configMeta = null;
    stateRevision = configRevision = 0;
    conflict = null;
    project();
    window.PoseWearFreeGeneration?.identity(next);
  }
  async function loadAccount(turn) {
    const [cloud, metadata, secret] = await Promise.all([
      request('/api/app/me/state'), request('/api/app/me/api-config'), request('/api/app/me/api-key', {}),
    ]);
    if (turn !== epoch) return;
    const local = sync.capture();
    const pending = localStorage.getItem(pendingKey());
    const previousRevision = Number(localStorage.getItem(revisionKey()));
    stateRevision = cloud.revision;
    adultEnabled = user?.adultAccess?.status === 'approved' && cloud.state.preferences.adult === true;
    configRevision = metadata.revision;
    configMeta = metadata.config;
    const {hasKey, ...safeConfig} = metadata.config;
    localStorage.setItem('wbCfg', JSON.stringify(safeConfig));
    if (pending && previousRevision !== cloud.revision) {
      conflict = {kind: 'state'};
      syncStatus = 'conflict';
      project(local, {...metadata.config, key: secret.key});
    } else {
      project(pending ? local : cloud.state, {...metadata.config, key: secret.key});
      syncStatus = pending ? 'pending' : 'idle';
      if (pending) schedule();
    }
    localStorage.setItem(revisionKey(), String(stateRevision));
  }
  async function refresh() {
    const retainedAccess = canUseAdult();
    const turn = ++epoch;
    status = retainedAccess ? 'ready' : 'loading'; error = ''; emit();
    try {
      const reply = await request('/api/app/me');
      if (turn !== epoch) return;
      if (user?.id !== reply.user?.id || store.owner() !== (reply.user?.id || 'guest')) resetIdentity(reply.user);
      user = reply.user;
      const active = epoch;
      if (user) await loadAccount(active);
      if (active !== epoch) return;
      status = user ? 'ready' : 'guest';
    } catch (failure) {
      adultEnabled = false;
      if (!user && store.owner() !== 'guest') resetIdentity(null);
      status = 'error'; error = failure.message;
    }
    emit();
    if (window.APP?.st.tab === 'studio') window.WB?.show();
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, 650);
  }
  function change(event) {
    if (!user || applying) return;
    if (!['fav','sel','ang','adult','ageOk','ageConfirmedAt','lang','tl','copyRefs','theme','pwUiLocale'].includes(event.detail.key)) return;
    generation++;
    localStorage.setItem(pendingKey(), '1');
    if (!conflict) {syncStatus = 'pending'; error = ''; schedule();}
    emit();
  }
  async function flush() {
    if (!user || inFlight || conflict || !localStorage.getItem(pendingKey())) return;
    const turn = epoch, version = generation;
    inFlight = true; syncStatus = 'syncing'; emit();
    try {
      const reply = await request('/api/app/me/state', {revision: stateRevision, state: sync.capture()}, 'PUT');
      if (turn !== epoch) return;
      error = '';
      stateRevision = reply.revision;
      localStorage.setItem(revisionKey(), String(stateRevision));
      if (version === generation) {localStorage.removeItem(pendingKey()); syncStatus = 'idle';}
      else {syncStatus = 'pending'; schedule();}
    } catch (failure) {
      if (turn !== epoch) return;
      if (failure.status === 401) {resetIdentity(null); status = 'guest';}
      else if (failure.status === 409) {conflict = {kind: 'state'}; syncStatus = 'conflict';}
      else syncStatus = 'error';
      error = failure.message;
    } finally {inFlight = false; emit();}
  }
  async function authenticate(route, credentials) {
    if (window.WB?.busy()) throw new Error('请等待当前生成完成后再切换账号');
    await request('/api/app/auth/' + route, credentials);
    await refresh();
    if (status === 'error') throw new Error(error);
  }
  async function saveConfig(config) {
    if (!user) {
      localStorage.setItem('wbCfg', JSON.stringify(config));
      store.changed('wbCfg');
      window.WB.applyConfig(config);
      return;
    }
    if (config.prov === 'local') {
      const {key, ...metadata} = config;
      localStorage.setItem('wbCfg', JSON.stringify(metadata));
      store.changed('wbCfg'); window.WB.applyConfig(config); return;
    }
    const turn = epoch;
    try {
      const reply = await request('/api/app/me/api-config', {revision: configRevision, config}, 'PUT');
      if (turn !== epoch) throw new Error('账号已切换，请重新保存');
      configRevision = reply.revision; configMeta = reply.config;
      const {key, hasKey, ...metadata} = {...config};
      localStorage.setItem('wbCfg', JSON.stringify(metadata));
      store.changed('wbCfg');
      window.WB.applyConfig(config);
      error = ''; emit();
    } catch (failure) {
      if (failure.status === 409 && turn === epoch) {conflict = {kind: 'config', config}; syncStatus = 'conflict'; error = failure.message; emit();}
      throw failure;
    }
  }
  async function resolveConflict(choice) {
    if (!user || !conflict) return;
    const selected = conflict;
    if (selected.kind === 'config') {
      const cloud = await request('/api/app/me/api-config');
      configRevision = cloud.revision;
      if (choice === 'local') {conflict = null; await saveConfig(selected.config);}
      else {
        const secret = await request('/api/app/me/api-key', {});
        configMeta = cloud.config; window.WB.applyConfig({...cloud.config, key: secret.key});
      }
    } else {
      const cloud = await request('/api/app/me/state');
      stateRevision = cloud.revision;
      localStorage.setItem(revisionKey(), String(stateRevision));
      if (choice === 'cloud') {
        applying = true;
        try {sync.apply(cloud.state); localStorage.removeItem(pendingKey());} finally {applying = false;}
      }
    }
    conflict = null; error = ''; syncStatus = 'idle'; emit();
    if (choice === 'local' && selected.kind === 'state') await flush();
  }
  async function importLocal({includeKey = false} = {}) {
    if (!user) throw new Error('请先登录账号');
    const local = sync.guestState(), current = sync.capture();
    const merged = {...local, favorites: [...new Set([...current.favorites, ...local.favorites])]};
    delete merged.config;
    merged.preferences.adult = canUseAdult();
    merged.preferences.ageConfirmedAt = sync.capture().preferences.ageConfirmedAt;
    applying = true;
    try {sync.apply(merged);} finally {applying = false;}
    generation++; localStorage.setItem(pendingKey(), '1'); await flush();
    if (syncStatus !== 'idle') throw new Error(error || '导入数据尚未同步');
    if (includeKey && local.config) await saveConfig(local.config);
    localStorage.setItem('pwAccountImported:' + user.id, '1'); emit();
  }
  async function signOut() {
    if (window.WB?.busy()) throw new Error('请等待当前生成完成后再退出');
    if (user && localStorage.getItem(pendingKey())) {await flush(); if (syncStatus !== 'idle') throw new Error('请先处理待同步数据再退出');}
    await request('/api/app/auth/logout', {});
    resetIdentity(null); status = 'guest'; syncStatus = 'idle'; error = ''; emit();
  }
  async function requestAdultAccess() {
    if (!user || status !== 'ready') throw new Error('请先登录账号');
    const reply = await request('/api/app/me/adult-access', {confirmAdult: true});
    user = reply.user; emit(); return getSnapshot();
  }
  async function setAdultEnabled(enabled) {
    if (!enabled) {adultEnabled = false; emit();}
    if (!user || status !== 'ready') throw new Error('请先登录账号');
    await flush();
    if (inFlight || conflict || localStorage.getItem(pendingKey())) throw new Error('请先处理待同步数据后再修改18+设置');
    const turn = epoch;
    try {
      const reply = await request('/api/app/me/adult-preference', {enabled}, 'PUT');
      if (turn !== epoch) throw new Error('账号状态已变化，请重试');
      user = reply.user; stateRevision = reply.revision;
      adultEnabled = reply.state.preferences.adult === true && user.adultAccess?.status === 'approved';
      localStorage.setItem(revisionKey(), String(stateRevision));
      project(reply.state); emit(); return getSnapshot();
    } catch (failure) {adultEnabled = false; emit(); throw failure;}
  }
  async function verifyAdultAccess() {
    if (!canUseAdult()) throw new Error('18+需登录、管理员批准并开启');
    const turn = epoch;
    const previous = canUseAdult();
    const previousStatus = user?.adultAccess?.status;
    try {
      const reply = await request('/api/app/me/adult-access');
      if (turn !== epoch) throw new Error('账号状态已变化');
      user = reply.user;
      adultEnabled = reply.enabled === true;
      const changed = previous !== canUseAdult() || previousStatus !== user?.adultAccess?.status;
      if (changed) emit();
      if (!canUseAdult()) throw new Error('18+权限已关闭或撤销');
      return true;
    } catch (failure) {
      const wasEnabled = adultEnabled;
      adultEnabled = false;
      if (wasEnabled) emit();
      throw failure;
    }
  }
  // Re-check when the tab is shown again; keep a slow backup while 18+ stays open.
  const quietlyVerifyAdult = () => {
    if (!canUseAdult() || document.hidden) return;
    verifyAdultAccess().catch(failure => {error = failure.message;});
  };
  setInterval(quietlyVerifyAdult, 300000);
  addEventListener('visibilitychange', () => {if (!document.hidden) quietlyVerifyAdult();});
  addEventListener('pw:local-change', change);
  addEventListener('online', () => {if (status === 'error') refresh(); else flush();});
  addEventListener('focus', () => {
    if (user && !inFlight && !localStorage.getItem(pendingKey()) && !window.WB?.busy()) refresh();
  });
  addEventListener('storage', event => {
    if (event.key === 'pwAccountOwner' && event.newValue !== store.owner()) {window.WB?.stop(); location.reload();}
  });
  window.PoseWearAccount = {getSnapshot, subscribe(fn) {listeners.add(fn); fn(getSnapshot()); return () => listeners.delete(fn);},
    signUp: credentials => authenticate('register', credentials), signIn: credentials => authenticate('login', credentials),
    loginProviders: () => request('/api/app/auth/providers'),
    startLinuxDO: async bind => {
      if (window.WB?.busy()) throw new Error('请等待当前生成完成后再切换账号');
      if (bind) {
        if (!user || status !== 'ready') throw new Error('请先登录账号');
        if (user.linuxdo?.bound === true) throw new Error('当前账号已绑定 Linux DO，无需再次授权绑定');
        await flush();
        if (inFlight || conflict || localStorage.getItem(pendingKey())) throw new Error('请先完成账号同步后再授权');
      }
      const reply = await request(bind ? '/api/app/me/auth/linuxdo/start' : '/api/app/auth/linuxdo/start', {});
      const target = new URL(reply.authorizeUrl);
      if (target.origin !== 'https://connect.linux.do' || target.pathname !== '/oauth2/authorize') throw new Error('授权地址无效');
      return target.href;
    },
    signOut, changePassword: async input => {
      await request('/api/app/auth/password', input);
      resetIdentity(null); status = 'guest'; syncStatus = 'idle'; emit();
    }, refresh, retry: async () => {
      if (status === 'error') return refresh(); await flush(); if (error) throw new Error(error);
    }, resolveConflict, importLocal, saveConfig, requestAdultAccess, setAdultEnabled, verifyAdultAccess,
    invalidateAdultAccess() {adultEnabled = false; emit();}, ready: null};
  window.PoseWearFreeGeneration?.bind(window.PoseWearAccount);
  window.PoseWearHistorySync?.bind(window.PoseWearAccount);
  window.PoseWearAccount.ready = refresh();
})();
