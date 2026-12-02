'use strict';
(() => {
  const rows = new Map(), controllers = new Set();
  const privateKey = key => /^[crp]:user_/.test(key || '');
  const prefix = type => ({portrait:'r:',costume:'c:',pose:'p:'})[type];
  let identity = null, epoch = 0;
  const account = () => window.PoseWearAccount?.getSnapshot();
  function requireLogin() {
    if (account()?.status === 'ready' && account().user) return true;
    window.APP.setTab('account');
    document.getElementById('accountGuest').classList.add('form-open');
    document.getElementById('accountUsernameInput').focus();
    window.APP.toast('请先登录后上传素材');
    return false;
  }
  async function request(path = '', {body, method = body === undefined ? 'GET' : 'POST'} = {}) {
    const snapshot = account(), owner = snapshot?.user?.id;
    if (!owner || !['ready','loading'].includes(snapshot.status)) throw Error('请先登录后上传素材');
    const turn = epoch, controller = new AbortController();
    controllers.add(controller);
    try {
      const form = body instanceof FormData;
      const reply = await fetch('/api/app/me/materials' + path, {method, credentials:'same-origin', cache:'no-store', signal:controller.signal,
        ...(body === undefined ? {} : {headers:form ? {} : {'content-type':'application/json'}, body:form ? body : JSON.stringify(body)})});
      const result = await reply.json();
      if (turn !== epoch || owner !== account()?.user?.id) throw new DOMException('账号已切换', 'AbortError');
      if (!reply.ok || result.code !== 0) throw Error(result.msg || '素材请求失败');
      return result.data;
    } finally { controllers.delete(controller); }
  }
  function install(row) {
    const type = row.type, payload = row.payload;
    const validID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.id);
    const validURLs = ['t','m','i','o'].every(tier => payload?.[tier] === '/api/app/me/materials/'+row.id+'/media/'+tier);
    const validAngles = type !== 'pose' || (payload?.angles?.length === 1 && ['t','m','i','o'].every(tier=>payload.angles[0][tier]===payload[tier]));
    if (!validID || !validURLs || !validAngles || !['portrait','costume','pose'].includes(type) || payload?.id !== 'user_' + row.id) throw Error('素材服务返回了无效数据');
    const k = prefix(type) + payload.id;
    const item = {...payload, type, k, ai:0, pwPrivate:true, pwOwner:account()?.user?.id, disabled:row.disabled, revision:row.revision};
    rows.set(row.id, row);
    window.APP.ITEMS[k] = item;
    return item;
  }
  async function resolve(keys) {
    const own = [...new Set(keys.filter(privateKey))];
    if (!own.length || !account()?.user) return;
    for (let start = 0; start < own.length; start += 100) {
      const batch = own.slice(start, start + 100);
      const result = await request('/resolve', {body:{keys:batch}});
      for (const key of batch) delete window.APP.ITEMS[key];
      result.list.forEach(install);
      for (const key of batch) if (!window.APP.ITEMS[key]) window.APP.dropPrivateMaterial(key);
    }
  }
  async function list({type = '', q = '', page = 1, pageSize = 20} = {}) {
    const result = await request('?' + new URLSearchParams({type,q,page,pageSize}));
    return {...result, items:result.list.map(install)};
  }
  async function upload(file, type) {
    if (!requireLogin()) throw Error('请先登录后上传素材');
    const form = new FormData(); form.set('image', file); form.set('type', type);
    const result = await request('', {body:form});
    const item = install(result);
    dispatchEvent(new CustomEvent('pw:materials-change'));
    return item;
  }
  function reset(next) {
    if (identity === next) return;
    identity = next; epoch++;
    controllers.forEach(controller => controller.abort()); controllers.clear(); rows.clear();
    if (window.APP) for (const [key,item] of Object.entries(window.APP.ITEMS)) if (item.pwPrivate) delete window.APP.ITEMS[key];
    dispatchEvent(new CustomEvent('pw:materials-identity'));
  }
  async function verify(keys) {
    const own = keys.filter(privateKey);
    await resolve(own);
    if (own.some(key => !window.APP.ok(window.APP.ITEMS[key]))) throw Error('私有素材不存在或不可用');
  }
  async function edit(id, payload) {
    const row = rows.get(id);
    install(await request('/'+id, {method:'PUT', body:{revision:row.revision,payload}}));
    dispatchEvent(new CustomEvent('pw:materials-change'));
  }
  async function remove(id) {
    const row = rows.get(id);
    await request('/'+id, {method:'DELETE', body:{revision:row.revision}});
    const key = prefix(row.type) + row.payload.id;
    delete window.APP.ITEMS[key]; rows.delete(id);
    window.APP.dropPrivateMaterial(key);
    dispatchEvent(new CustomEvent('pw:materials-change'));
  }
  window.PoseWearUserMaterials = {privateKey, requireLogin, resolve, list, upload, reset, verify, edit, remove, rows};
})();
