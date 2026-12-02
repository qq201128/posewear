'use strict';
(() => {
  const A = window.PoseWearAccount, $ = id => document.getElementById(id);
  let enabled = false, busy = false, loading = false;
  const outcomes = {
    signed_in: 'Linux DO 登录成功', bound: 'Linux DO 绑定成功', cancelled: '已取消 Linux DO 授权',
    invalid: '授权已过期或账号状态已变化，请重新授权', conflict: '此 Linux DO 账号已绑定，无法重复绑定',
    changed: '授权登录配置已变化，请重新授权', unavailable: 'Linux DO 授权失败，请稍后重试',
  };
  function message(text = '', status = 'error') {
    $('accountOAuthMessage').textContent = text;
    $('accountOAuthMessage').dataset.status = status;
  }
  function render(state = A.getSnapshot()) {
    const user = state.user, bound = user?.linuxdo?.bound === true;
    $('accountLinuxDOLogin').hidden = !enabled || !!user;
    $('accountLinuxDOLogin').disabled = busy || loading || state.status === 'loading';
    $('accountLinuxDOSecurity').hidden = !user || (!enabled && !bound);
    $('accountLinuxDOBind').hidden = !enabled || bound;
    $('accountLinuxDOBind').disabled = busy || loading || state.status !== 'ready';
    $('accountLinuxDOStatus').textContent = bound ? '已绑定' : '未绑定';
    $('accountLinuxDOUsername').textContent = bound ? user.linuxdo.username : '';
    $('accountPasswordPanel').hidden = user?.hasPassword === false;
  }
  async function load() {
    if (loading) return;
    loading = true; $('accountOAuthError').textContent = ''; $('accountOAuthRetry').hidden = true; render();
    try {
      const providers = await A.loginProviders();
      if (typeof providers?.linuxdo?.enabled !== 'boolean') throw new Error('授权登录配置无效');
      enabled = providers.linuxdo.enabled;
    } catch (error) {
      enabled = false; $('accountOAuthError').textContent = error.message; $('accountOAuthRetry').hidden = false;
    } finally {loading = false; render();}
  }
  async function start(bind) {
    if (busy) return;
    busy = true; message(); render();
    try {location.assign(await A.startLinuxDO(bind));}
    catch (error) {message(error.message);}
    finally {busy = false; render();}
  }
  const url = new URL(location.href), outcome = url.searchParams.get('linuxdo');
  if (outcome !== null) {
    url.searchParams.delete('linuxdo');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    const status = ['signed_in', 'bound'].includes(outcome) ? 'success' : outcome === 'cancelled' ? 'info' : 'error';
    message(outcomes[outcome] || outcomes.invalid, status);
  }
  $('accountLinuxDOLogin').onclick = () => start(false);
  $('accountLinuxDOBind').onclick = () => start(true);
  $('accountOAuthRetry').onclick = load;
  A.subscribe(render);
  load();
})();
