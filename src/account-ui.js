'use strict';
(() => {
  const A = window.PoseWearAccount, $ = selector => document.querySelector(selector);
  let mode = 'signin', busy = false, memberId = null, section = 'overview';
  const security = document.createElement('section');
  security.id = 'accountSecurity'; security.className = 'account-card';
  security.dataset.accountPage = 'security'; security.hidden = true;
  security.innerHTML = '<h2 tabindex="-1">账户安全</h2><div id="accountSecurityBody"></div>';
  $('#accountSec .account-grid').append(security);
  const securitySlots = ['#accountLinuxDOSecurity', '#accountPasswordPanel'].map(selector => {
    const element = $(selector), marker = document.createComment('account security control location');
    element.before(marker); return {element, marker};
  });
  $('[data-account-section=overview]').setAttribute('aria-controls', 'accountOverview');
  $('[data-account-section=security]').setAttribute('aria-controls', 'accountSecurity');
  function renderSections() {
    const member = !!A.getSnapshot().user;
    $('#accountSec').dataset.accountView = section;
    for (const {element, marker} of securitySlots) {
      const parent = member ? $('#accountSecurityBody') : marker.parentElement;
      if (element.parentElement !== parent) member ? parent.append(element) : marker.after(element);
    }
    for (const page of document.querySelectorAll('#accountSec [data-account-page]')) {
      page.hidden = member ? page.dataset.accountPage !== section : ['security', 'materials'].includes(page.dataset.accountPage);
    }
    for (const button of document.querySelectorAll('[data-account-section]')) {
      if (button.dataset.accountSection === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const current = $(`#accountSec [data-account-page="${section}"]`);
    const feedbackParent = member ? current : $('#accountOverview');
    if ($('#accountFeedback').parentElement !== feedbackParent) feedbackParent.append($('#accountFeedback'));
  }
  function revealSection() {
    if (document.body.dataset.tab !== 'account' || !A.getSnapshot().user) return;
    const nav = $('.account-member-nav'), button = nav.querySelector('[aria-current=page]');
    nav.scrollTo({left: button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2, behavior: 'instant'});
  }
  addEventListener('resize', revealSection);
  new MutationObserver(revealSection).observe($('.account-member-nav'), {childList: true, characterData: true, subtree: true});
  function selectSection(value) {
    if (!A.getSnapshot().user || !$(`#accountSec [data-account-page="${value}"]`)) return;
    section = value; message();
    $('#accountPasswordPanel').open = section === 'security' && A.getSnapshot().user.hasPassword !== false;
    if (section !== 'preferences') $('#accountContentAccess').open = false;
    renderSections();
    scrollTo({top: 0, behavior: 'instant'});
    revealSection();
    const target = section === 'security'
      ? $(A.getSnapshot().user.hasPassword !== false ? '#accountOldPassword' : '#accountLinuxDOSecurity')
      : section === 'preferences' ? $('#accountMemberLocale') : section === 'overview' ? $('#accountTitle')
      : section === 'links' ? $('#accountMemberLinks') : $(`#accountSec [data-account-page="${section}"] h2`);
    target?.focus({preventScroll: true});
    dispatchEvent(new CustomEvent('pw:account-section', {detail: {section}}));
  }
  $('#accountPreferences').append($('#languageMenu'), $('#themeMenu'));
  for (const [selector, label] of [['#languageMenu summary', '语言设置'], ['#theme', '外观']]) {
    const text = document.createElement('span');
    text.className = 'settings-label';
    text.textContent = label;
    $(selector).append(text);
  }
  const poseDesktop = matchMedia('(min-width: 1024px)');
  const mobileLayout = matchMedia('(max-width: 1023px)');
  function placeSettings() {
    const account = document.body.dataset.tab === 'account';
    const member = account && !!A.getSnapshot().user;
    const guest = account && !member;
    const guestAccount = guest && poseDesktop.matches;
    if (account) $('#personalLabel').textContent = window.PWLocale.t('我的');
    if (member) $('#q').placeholder = window.PWLocale.t('搜索素材、作品或功能...');
    const desktopHeader = !guest && poseDesktop.matches;
    const inHeader = mobileLayout.matches || desktopHeader;
    (inHeader || guestAccount ? $('.tools') : $('#accountPreferences')).append($('#languageMenu'), $('#themeMenu'));
    if (!account) $('#accountContentAccess').open = false;
  }
  new MutationObserver(placeSettings).observe(document.body, {attributes: true, attributeFilter: ['data-tab']});
  poseDesktop.addEventListener('change', placeSettings);
  mobileLayout.addEventListener('change', placeSettings);
  placeSettings();
  function message(text = '') {$('#accountMessage').textContent = text;}
  async function action(run, success = '') {
    if (busy) return;
    busy = true; message(); render();
    try {await run(); message(success);} catch (error) {message(error.message);}
    finally {busy = false; render();}
  }
  function synchronization(state) {
    const history = window.PoseWearHistorySync.getSnapshot();
    const accountStatus = state.status === 'error' ? 'error' : state.status === 'loading' ? 'syncing' : state.syncStatus;
    const historyLabels = {error: '生成记录同步失败', pending: '生成记录等待同步', syncing: '正在同步生成记录…'};
    const historyStatus = state.user && !['error', 'conflict'].includes(accountStatus) && historyLabels[history.status] ? history.status : null;
    return {status: historyStatus || accountStatus, label: historyLabels[historyStatus], error: state.error || (state.user && history.status === 'error' ? history.error : '')};
  }
  function renderMember(state) {
    const user = state.user, configured = window.WB.configured();
    if (memberId !== (user?.id ?? null)) {
      memberId = user?.id ?? null;
      $('#accountContentAccess').open = false;
      $('#accountPasswordForm').reset();
      $('#accountPasswordPanel').open = false;
      section = 'overview';
    }
    document.body.classList.toggle('account-member', !!user);
    renderSections();
    $('#accountAvatar').textContent = Array.from(user?.name || user?.username || 'Y')[0].toUpperCase();
    const created = user?.createdAt && new Date(user.createdAt);
    const validDate = created && !Number.isNaN(created.getTime());
    $('#accountCreated').hidden = !validDate;
    $('#accountCreatedDate').textContent = validDate ? `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, '0')}-${String(created.getDate()).padStart(2, '0')}` : '';
    $('#accountCreatedDate').dateTime = validDate ? user.createdAt : '';
    const syncState = synchronization(state).status;
    const labels = {idle: '同步正常', pending: '待同步', syncing: '正在同步…', error: '同步失败', conflict: '云端数据已更新'};
    $('#accountMemberSync').dataset.status = syncState;
    $('#accountMemberSync').textContent = labels[syncState];
    $('#accountMemberApiBadge').dataset.configured = String(configured);
    $('#accountMemberApiBadge').textContent = configured ? '已配置' : '未配置';
    $('#accountApiOpen').dataset.configured = String(configured);
    if (user) {
      $('#accountApiHint').textContent = configured ? '您的 API 已配置完成，可前往工作台进行创作。' : '配置生图 API 后，即可使用相关创作功能。';
      $('#accountApiOpen').textContent = configured ? 'API 配置已就绪' : '配置生图服务';
    }
    renderMemberPreferences();
  }
  function renderMemberPreferences() {
    $('#accountMemberLocale').value = $('#uiLocale').value;
    for (const button of document.querySelectorAll('[data-account-theme]')) {
      button.setAttribute('aria-pressed', String(button.dataset.accountTheme === document.documentElement.dataset.theme));
    }
  }
  function render() {
    const state = A.getSnapshot(), user = state.user;
    const sync = synchronization(state);
    document.body.classList.toggle('account-guest', !user);
    $('#accountGuest').dataset.mode = mode;
    $('#accountSync').hidden = !user && state.status === 'guest';
    placeSettings();
    $('#accountGuest').hidden = !!user;
    $('#accountMember').hidden = !user;
    $('#accountUsername').textContent = user?.name || user?.username || '';
    $('#accountImport').hidden = !state.importAvailable;
    const mobileExtras = $('#accountMobileExtras');
    if (mobileExtras) mobileExtras.hidden = false;
    const mobileSignOut = $('#accountMobileSignOut');
    if (mobileSignOut) mobileSignOut.hidden = !user;
    $('#accountConfirmLabel').hidden = mode !== 'signup';
    $('#accountConfirm').required = mode === 'signup';
    $('#accountPassword').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    $('#accountSubmit').textContent = mode === 'signup' ? '注册账号' : '登录';
    for (const button of document.querySelectorAll('[data-account-mode]')) button.setAttribute('aria-selected', String(button.dataset.accountMode === mode));
    $('#accountRetry').hidden = !['error', 'pending'].includes(sync.status);
    $('#accountConflict').hidden = state.syncStatus !== 'conflict';
    const labels = {idle: '已同步', pending: '待同步', syncing: '正在同步…', error: '同步失败', conflict: '云端数据已更新'};
    $('#accountSync').textContent = state.status === 'loading' ? '正在连接账号…' : !user ? '游客数据仅保存在本机' : sync.label || labels[state.syncStatus];
    $('#accountSync').dataset.status = sync.status;
    $('#accountServiceError').textContent = sync.error || '';
    const configured = window.WB.configured();
    $('#accountApiStatus').textContent = configured ? window.WB.provLabel() : user ? '未配置 API' : '未配置';
    $('#accountApiHint').textContent = user ? 'API Key 加密保存在账号中，登录其他设备后可继续使用。' : configured ? '游客 API Key 保存在当前浏览器，登录后可选择导入账号。' : '配置后可使用生图 API 进行创作';
    $('#accountApiOpen').textContent = user ? '配置生图服务' : configured ? '编辑设置' : '去设置';
    $('#accountApiNote').textContent = user ? 'API Key 加密保存到账号；当前页面只在内存中使用。' : 'API Key 保存在此浏览器。使用公共设备后，请清除密钥。';
    renderMember(state);
    const adultStatus = user?.adultAccess?.status || 'none';
    const adultHint = document.querySelector('.account-adult-hint');
    if (adultHint) adultHint.textContent = window.PWLocale.t(!user ? '请登录后申请，需管理员审批' : adultStatus === 'pending' ? '申请待管理员审批' : adultStatus === 'approved' ? (state.canUseAdult ? '已批准 · 已开启' : '已批准 · 点击开启') : adultStatus === 'rejected' ? '申请已拒绝 · 可重新申请' : '确认成年并申请管理员审批');
    for (const control of document.querySelectorAll('[data-account-action],#accountSubmit,#accountUsernameInput,#accountPassword,#accountPasswordToggle,#accountConfirm,#accountApiOpen,#adultSw,#uiLocale,#copyRefs,[data-theme-choice],[data-lang],[data-account-theme],#accountMemberLocale,#accountMemberApiBadge,#accountOldPassword,#accountNewPassword,#accountNewConfirm')) control.disabled = busy || state.status === 'loading';
  }
  $('#accountMemberThemes').onclick = event => {
    const button = event.target.closest('[data-account-theme]');
    if (button && !button.disabled) window.PoseWearTheme.select(button.dataset.accountTheme);
  };
  $('#accountMemberLocale').onchange = event => {
    $('#uiLocale').value = event.target.value;
    $('#uiLocale').dispatchEvent(new Event('change', {bubbles: true}));
  };
  new MutationObserver(renderMemberPreferences).observe(document.documentElement, {attributes: true, attributeFilter: ['lang', 'data-theme']});
  $('.account-member-nav').onclick = event => {
    const button = event.target.closest('[data-account-section]');
    if (button) selectSection(button.dataset.accountSection);
  };
  function passwordVisibility(visible) {
    $('#accountPassword').type = visible ? 'text' : 'password';
    $('#accountPasswordToggle').setAttribute('aria-pressed', String(visible));
    $('#accountPasswordToggle').setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
  }
  $('#accountPasswordToggle').onclick = () => passwordVisibility($('#accountPassword').type === 'password');
  $('#accountMobileLogin')?.addEventListener('click', () => {
    $('#accountGuest')?.classList.add('form-open');
    $('#accountUsernameInput')?.focus();
  });
  for (const button of document.querySelectorAll('[data-account-mode]')) button.onclick = () => {
    mode = button.dataset.accountMode; passwordVisibility(false); message(); render(); $('#accountUsernameInput').focus();
  };
  $('#accountAuthForm').onsubmit = event => {
    event.preventDefault();
    const credentials = {username: $('#accountUsernameInput').value.trim(), password: $('#accountPassword').value};
    if (mode === 'signup' && credentials.password !== $('#accountConfirm').value) return message('两次输入的密码不一致');
    action(async () => {
      await (mode === 'signup' ? A.signUp(credentials) : A.signIn(credentials));
      $('#accountAuthForm').reset();
      passwordVisibility(false);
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
  $('#accountMobileSignOut')?.addEventListener('click', () => action(() => A.signOut()));
  $('#accountMobileApiOpen')?.addEventListener('click', () => window.WB.cfgOpen());
  $('#accountRetry').onclick = () => action(async () => {await A.retry(); await window.PoseWearHistorySync.sync();});
  $('#accountUseCloud').onclick = () => action(() => A.resolveConflict('cloud'));
  $('#accountUseLocal').onclick = () => action(() => A.resolveConflict('local'));
  $('#accountImportButton').onclick = () => action(() => A.importLocal({includeKey: $('#accountImportKey').checked}), '本机数据已导入账号');
  $('#accountApiOpen').onclick = () => window.WB.cfgOpen();
  $('#accountMemberApiBadge').onclick = () => window.WB.cfgOpen();
  A.subscribe(render);
  window.PoseWearHistorySync.subscribe(render);
  addEventListener('pw:config-change', render);
})();
