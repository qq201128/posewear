'use strict';
(() => {
  const C = window.PoseWearCatalog;
  const read = C.readLS;
  const raw = key => localStorage.getItem(key);
  const decode = (values, key, fallback) => values?.[key] ? JSON.parse(values[key]) : fallback;
  function capture() {
    const angles = read('ang') || {};
    return {favorites: [...new Set(read('fav') || [])],
      references: (read('sel') || []).map(k => ({k, ai: angles[k] || 0})),
      preferences: {theme: raw('theme') || 'system', uiLocale: raw('pwUiLocale') || 'zh',
        lang: read('lang') || 'zh', tl: read('tl') || 'zh', copyRefs: read('copyRefs') !== false,
        adult: read('adult') === true, ageConfirmedAt: read('ageConfirmedAt') || null}};
  }
  function hydrateUI() {
    window.PoseWearTheme.select(raw('theme') || 'system');
    window.PWLocale.select(raw('pwUiLocale') || 'zh');
    const copy = document.getElementById('copyRefs');
    copy.checked = read('copyRefs') !== false;
    window.APP?.restoreAccountState();
  }
  function apply(state) {
    const pref = state.preferences;
    const values = {fav: state.favorites, sel: state.references.map(ref => ref.k),
      ang: Object.fromEntries(state.references.map(ref => [ref.k, ref.ai])), lang: pref.lang, tl: pref.tl,
      copyRefs: pref.copyRefs, adult: pref.adult, ageOk: pref.ageConfirmedAt !== null, ageConfirmedAt: pref.ageConfirmedAt};
    for (const [key, value] of Object.entries(values)) C.writeLS(key, value);
    localStorage.setItem('theme', pref.theme);
    localStorage.setItem('pwUiLocale', pref.uiLocale);
    hydrateUI();
  }
  function guestState() {
    const values = window.PoseWearAccountStorage.guest();
    const refs = decode(values, 'sel', []), angles = decode(values, 'ang', {});
    return {favorites: decode(values, 'fav', []), references: refs.map(k => ({k, ai: angles[k] || 0})),
      preferences: {theme: values?.theme || 'system', uiLocale: values?.pwUiLocale || 'zh',
        lang: decode(values, 'lang', 'zh'), tl: decode(values, 'tl', 'zh'), copyRefs: decode(values, 'copyRefs', true),
        adult: decode(values, 'adult', false), ageConfirmedAt: decode(values, 'ageConfirmedAt', null)},
      config: decode(values, 'wbCfg', null)};
  }
  window.PoseWearAccountSync = {capture, apply, hydrateUI, guestState};
})();
