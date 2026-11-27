'use strict';
(() => {
  const A = window.PoseWearAccount, $ = selector => document.querySelector(selector);
  let mode = 'signin', busy = false;
  $('#accountAdult').append($('#adultSw'));
  $('#accountPreferences').append($('#languageMenu'), $('#themeMenu'));
  $('#languageMenu summary').append(document.createTextNode('语言设置'));
  $('#theme').append(document.createTextNode('外观'));
  function message(text = '') {$('#accountMessage').textContent = text;}
  async function action(run, success = '') {
    if (busy) return;
    busy = true; message(); render();
    try {await run(); message(success);} catch (error) {message(error.message);}
    finally {busy = false; render();}
  }
  function render() {
    const state = A.getSnapshot(), user = state.user;
    $('#accountGuest').hidden = !!user;
    $('#accountMember').hidden = !user;
    $('#accountUsername').textContent = user?.username || '';
    $('#personalUser').textContent = user?.username || window.PWLocale.t('游客模式');
    $('#personalUser').setAttribute('translate', 'no');
    $('#accountImport').hidden = !state.importAvailable;
    $('#accountConfirmLabel').hidden = mode !== 'signup';
    $('#accountConfirm').required = mode === 'signup';
    $('#accountPassword').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    $('#accountSubmit').textContent = mode === 'signup' ? '注册账号' : '登录';
    for (const button of document.querySelectorAll('[data-account-mode]')) button.setAttribute('aria-selected', String(button.dataset.accountMode === mode));
    $('#accountRetry').hidden = !['error', 'pending'].includes(state.syncStatus) && state.status !== 'error';
    $('#accountConflict').hidden = state.syncStatus !== 'conflict';
    const labels = {idle: '已同步', pending: '待同步', syncing: '正在同步…', error: '同步失败', conflict: '云端数据已更新'};
    $('#accountSync').textContent = state.status === 'loading' ? '正在连接账号…' : !user ? '游客数据仅保存在本机' : labels[state.syncStatus];
    $('#accountServiceError').textContent = state.error || '';
    $('#accountApiStatus').textContent = window.WB.configured() ? window.WB.provLabel() : '未配置 API';
    $('#accountApiHint').textContent = user ? 'API Key 加密保存在账号中，登录其他设备后可继续使用。' : '游客 API Key 保存在当前浏览器，登录后可选择导入账号。';
    $('#accountApiNote').textContent = user ? 'API Key 加密保存到账号；当前页面只在内存中使用。' : 'API Key 保存在此浏览器。使用公共设备后，请清除密钥。';
    for (const control of document.querySelectorAll('[data-account-action],#accountSubmit,#accountUsernameInput,#accountPassword,#accountConfirm,#accountApiOpen,#adultSw,#uiLocale,#copyRefs,[data-theme-choice],[data-lang]')) control.disabled = busy || state.status === 'loading';
  }
  for (const button of document.querySelectorAll('[data-account-mode]')) button.onclick = () => {
    mode = button.dataset.accountMode; message(); render(); $('#accountUsernameInput').focus();
  };
  $('#accountAuthForm').onsubmit = event => {
    event.preventDefault();
    const credentials = {username: $('#accountUsernameInput').value.trim(), password: $('#accountPassword').value};
    if (mode === 'signup' && credentials.password !== $('#accountConfirm').value) return message('两次输入的密码不一致');
    action(async () => {
      await (mode === 'signup' ? A.signUp(credentials) : A.signIn(credentials));
      $('#accountAuthForm').reset();
      $('#accountPasswordPanel').open = false;
    });
  };
  $('#accountPasswordForm').onsubmit = event => {
    event.preventDefault();
    if ($('#accountNewPassword').value !== $('#accountNewConfirm').value) return message('两次输入的密码不一致');
    action(async () => {
      await A.changePassword({currentPassword: $('#accountOldPassword').value, newPassword: $('#accountNewPassword').value});
      $('#accountPasswordForm').reset(); $('#accountPasswordPanel').open = false;
    }, '密码已修改');
  };
  $('#accountSignOut').onclick = () => action(() => A.signOut());
  $('#accountRetry').onclick = () => action(() => A.retry());
  $('#accountUseCloud').onclick = () => action(() => A.resolveConflict('cloud'));
  $('#accountUseLocal').onclick = () => action(() => A.resolveConflict('local'));
  $('#accountImportButton').onclick = () => action(() => A.importLocal({includeKey: $('#accountImportKey').checked}), '本机数据已导入账号');
  $('#accountApiOpen').onclick = () => window.WB.cfgOpen();
  A.subscribe(render);
  addEventListener('pw:config-change', render);
})();
