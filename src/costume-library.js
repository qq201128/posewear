'use strict';
(() => {
  const {esc, COL_SWATCH} = window.PoseWearCatalog;
  // A reference can contain several garments and accessories; matching is inclusive.
  const garmentRules = {
    上衣: /\b(tops?|shirts?|t-?shirts?|tees?|blouses?|sweaters?|knitwear|camisoles?|tanks?|vests?|hoodies?|sweatshirts?)\b/i,
    下装: /\b(skirts?|shorts?|trousers|pants|jeans|skorts?|leggings)\b/i,
    连衣裙: /\b(dress(?:es)?|gowns?)\b/i,
    外套: /\b(coats?|jackets?|cardigans?|blazers?|parkas?|capes?)\b/i,
    套装: /\b(suits?|sets?|tracksuits?|uniforms?|pajamas|pyjamas)\b/i,
    内衣: /\b(bras?|panties|lingerie|underwear|corsets?|bikinis?|swimsuits?|bodysuits?)\b/i,
  };
  const groupRules = {
    '鞋包配饰': /\b(shoes?|boots?|heels|pumps|sneakers|sandals|loafers?|bags?|totes?|backpacks?|purses?|clutches?|hats?|belts?|gloves?|necklaces?|earrings?|chokers?|scarves|scarfs|socks|stockings|tights)\b/i,
    '发型美妆': /\b(hair|hairstyles?|ponytails?|braids?|buns?|headbands?|hairpins?|makeup|lipstick|eyeshadow)\b/i,
  };
  const groups = ['', '服饰/服装', '鞋包配饰', '发型美妆', '其他'];
  const colors = ['黑', '白', '灰', '米', '棕', '红', '粉', '紫', '蓝', '藏青'];
  const swatches = {
    黑: '#08090a', 白: '#fff', 灰: '#b7b9bc', 米: '#e8cdb0', 棕: '#ad7852',
    红: '#ec2026', 粉: '#f55988', 紫: '#e96abd', 蓝: '#2d70cb', 藏青: '#152664',
  };
  const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.2-.9Z"/></svg>';

  function values(item, key) {
    const text = `${item.kw || ''} ${item.en || ''}`;
    const garments = Object.entries(garmentRules).filter(([, rule]) => rule.test(text)).map(([name]) => name);
    if (key === 'garment') return garments.length ? garments : ['其他'];
    const found = Object.entries(groupRules).filter(([, rule]) => rule.test(text)).map(([name]) => name);
    if (!garments.length && !found.length) found.push('其他');
    return ['服饰/服装', ...found];
  }

  function chip({key, value, label = value, active, swatch = false}) {
    const style = swatch ? ` style="--sw:${swatches[value] || COL_SWATCH[value]}"` : '';
    const content = swatch ? '<span class="costume-swatch" aria-hidden="true"></span>' : esc(label);
    return `<button type="button" class="chip${active ? ' on' : ''}${swatch ? ' costume-color' : ''}" data-k="${key}" data-v="${esc(value)}" aria-pressed="${active}" aria-label="${esc(label)}" title="${esc(label)}"${style}>${content}</button>`;
  }

  function render(filters, expanded) {
    const current = filters.kind ?? '服饰/服装';
    const categories = groups.map(value => chip({key:'kind', value, label:value || '全部', active:current === value})).join('');
    const swatch = value => chip({key:'col', value, active:filters.col === value, swatch:true});
    const extraColors = Object.keys(COL_SWATCH).filter(value => !colors.includes(value));
    const types = [...Object.keys(garmentRules), '其他'].map(value => chip({key:'garment', value, active:filters.garment === value})).join('');
    return `<div class="costume-category-row"><div class="costume-categories" data-filter="kind" role="group" aria-label="服装分类">${categories}</div><div class="costume-random"></div></div>` +
      `<div class="costume-facets"><div class="costume-colors" role="group" aria-label="颜色"><span class="costume-filter-label">颜色：</span>${colors.map(swatch).join('')}` +
      `<details class="costume-more-colors"><summary aria-label="更多颜色" title="更多颜色">···</summary><div class="costume-color-pop">${extraColors.map(swatch).join('')}</div></details></div>` +
      `<div class="costume-types" role="group" aria-label="类型"><span class="costume-filter-label">类型：</span>${types}` +
      `<button type="button" class="costume-expand" data-costume-more aria-label="更多筛选" title="更多筛选" aria-controls="filters" aria-expanded="${expanded}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div></div>`;
  }

  document.addEventListener('pointerdown', event => {
    const popup = document.querySelector('.costume-more-colors[open]');
    if (popup && !popup.contains(event.target)) popup.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const popup = document.querySelector('.costume-more-colors[open]');
    if (!popup) return;
    event.preventDefault();
    event.stopPropagation();
    popup.open = false;
    popup.querySelector('summary').focus({preventScroll: true});
  });

  window.PoseWearCostume = {values, render, star};
})();
