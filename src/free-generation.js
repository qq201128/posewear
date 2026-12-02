'use strict';
(() => {
  const $ = selector => document.querySelector(selector);
  const tr = text => window.PWLocale?.t(text) || text;
  let user = null, quota = null, error = '', loading = false, epoch = 0, pending = null;
  const modeKey = () => 'pwFreeGenerationMode:' + user.id;
  const own = () => !!user && localStorage.getItem(modeKey()) === 'own';
  const active = () => !!user && !own() && quota?.enabled !== false;
  const snapshot = () => ({user, quota, error, loading, active: active()});
  function quotaLabel() {
    if (loading) return '正在读取免费额度…';
    if (error) return error;
    if (!quota?.enabled) return '免费生图服务未启用，请切换自有服务';
    return '今日剩余 ' + quota.remaining + ' / ' + quota.dailyLimit;
  }
  function render() {
    $('#cfGenerationSource').hidden = !user;
    $('#cfGenerationMode').value = own() ? 'own' : 'free';
    $('#cfFreeStatus').textContent = quotaLabel();
    $('#cfFreeStatus').classList.toggle('bad', !!error);
    const free = active();
    $('#cfg').classList.toggle('free-service', free);
    $('#cfFreeSummary').hidden = !user || own();
    $('#cfOwnSettings').hidden = free;
    for (const id of ['cfClr', 'cfExp', 'cfImp', 'cfTest', 'cfSave']) $('#'+id).hidden = free;
    for (const id of ['wbFreeQuota', 'tgFreeQuota']) {
      const el = $('#'+id); el.hidden = !user;
      el.textContent = quotaLabel();
      el.title = tr('北京时间每天零点重置，成功一张扣一次');
    }
    window.WB?.refreshProvider();
  }
  function validateQuota(data) {
    return data && typeof data.enabled === 'boolean' && typeof data.model === 'string' &&
      ['dailyLimit', 'used', 'reserved', 'remaining'].every(key => Number.isInteger(data[key]) && data[key] >= 0) &&
      typeof data.resetsAt === 'string' && Number.isFinite(Date.parse(data.resetsAt));
  }
  async function loadQuota(turn) {
    loading = true; error = ''; render();
    try {
      const response = await fetch('/api/app/me/free-generation', {credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000)});
      const reply = await response.json();
      if (!response.ok || reply.code !== 0) throw Error(reply.msg || '免费生图额度读取失败');
      if (!validateQuota(reply.data)) throw Error('免费生图额度数据无效');
      if (turn === epoch) quota = reply.data;
    } catch (failure) { if (turn === epoch) error = failure.message || '免费生图额度读取失败'; }
    finally { if (turn === epoch) {loading = false; render();} }
  }
  function refresh() {
    if (!user) return Promise.resolve();
    if (pending) return pending;
    const turn = epoch;
    pending = loadQuota(turn).finally(() => {if (turn === epoch) pending = null;});
    return pending;
  }
  function identity(next) {
    if (user?.id === next?.id) return;
    user = next; quota = null; error = ''; pending = null; loading = false; epoch++;
    render(); if (user) refresh();
  }
  function bind(account) {
    account.subscribe(state => identity(state.user));
  }
  async function preflight(count) {
    if (!active()) return false;
    const turn = epoch;
    await refresh();
    if (turn !== epoch || !user) throw Error('账号已切换');
    if (error) throw Error(error);
    if (!quota?.enabled) throw Error('免费生图服务未启用，请切换自有服务');
    if (quota.remaining < count) throw Error('免费额度不足，请减少生成张数或切换自有服务');
    return true;
  }
  async function generate(job) {
    const body = new FormData();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const requestId = [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
    body.set('requestId', requestId); body.set('prompt', job.prompt); body.set('ratio', job.ratio);
    job.images.forEach((image, i) => body.append('image[]', image, 'reference-'+i+'.jpg'));
    let response;
    try {response = await fetch('/api/app/me/free-generation', {method: 'POST', credentials: 'same-origin', cache: 'no-store', body, signal: job.signal});}
    catch (failure) {
      if (failure.name === 'AbortError') throw failure;
      throw Error('免费生图服务连接失败或超时', {cause: failure});
    }
    if (!response.ok) {
      const reply = await response.json(); const failure = Error(reply.msg || '免费生图失败');
      failure.status = response.status; throw failure;
    }
    if (!response.headers.get('content-type')?.startsWith('image/')) throw Error('免费生图服务返回了无效图片');
    return {blob: await response.blob()};
  }
  $('#cfGenerationMode').onchange = event => {
    if (!user || window.WB?.busy()) {render(); return;}
    localStorage.setItem(modeKey(), event.target.value);
    render(); refresh();
  };
  for (const name of ['focus', 'visibilitychange']) addEventListener(name, () => {if (!document.hidden) refresh();});
  window.PoseWearFreeGeneration = {bind, identity, active, snapshot, refresh, preflight, generate, render,
    label: () => '每日免费' + (quota?.model ? ' · ' + quota.model : ''),
    configured: () => quota?.enabled === true && !error};
})();
