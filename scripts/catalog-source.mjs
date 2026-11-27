import { createHash } from 'node:crypto';

export const publishedSite = process.env.POSEWEAR_CATALOG_URL || process.env.POSEWEAR_SITE || '';
export const collections = {
  pose:     { file:'poses',       names:['姿势','Poses','ポーズ'] },
  depth:    { file:'depths',      names:['深度姿势','Depth poses','深度ポーズ'] },
  costume:  { file:'costumes',    names:['服装','Outfits','衣装'] },
  anime:    { file:'anime',       names:['动画服装','Anime outfits','アニメ衣装'] },
  portrait: { file:'portraits',   names:['人像','Portraits','人物'] },
  expr:     { file:'expressions', names:['表情','Expressions','表情'] },
  hair:     { file:'hair',        names:['发型','Hairstyles','髪型'] },
  dyn:      { file:'dynasties',   names:['历代服饰','Historical dress','歴代衣装'] },
  scene:    { file:'scenes',      names:['场景','Scenes','背景'] },
  light:    { file:'lights',      names:['光影','Lighting','照明'] },
  prop:     { file:'props',       names:['道具','Props','小物'] },
  furn:     { file:'furniture',   names:['家具','Furniture','家具'] },
};
export const catalogNames = Object.values(collections).map(collection => collection.file);

async function checkedText(url) {
  const response = await fetch(url, { signal:AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Could not load ${url.pathname} (HTTP ${response.status})`);
  return response.text();
}

// Read the filenames that the actual SPA loads. Published builds carry a content hash;
// the source preview serves the same catalogs without a hash.
export async function catalogIndex(base) {
  if (!base) throw new Error('Set POSEWEAR_CATALOG_URL or POSEWEAR_SITE to the self-hosted site');
  const home = new URL(base);
  const manifest = JSON.parse(await checkedText(new URL('/catalog-manifest.json',home)));
  if (!manifest.version || !manifest.files) throw new Error('Invalid published catalog manifest');
  const files = new Map();
  for (const [name,file] of Object.entries(manifest.files)) {
    if (!file || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('Invalid catalog checksum: '+name);
    const url = new URL(file.url,home);
    if (url.origin !== home.origin) throw new Error('Catalog must be hosted on the configured site');
    files.set(name,{url,digest:file.sha256,count:file.count});
  }
  const missing = catalogNames.filter(name => !files.has(name));
  if (missing.length) throw new Error('Missing catalog filenames: '+missing.join(', '));
  const site = new URL(manifest.site || home,home).href;
  return {files,site,version:manifest.version,assetHost:new URL(manifest.assetHost || site,site).href};
}

export async function readCatalog(index,name) {
  const {url,digest} = index.files.get(name);
  const text = await checkedText(url);
  if (digest && createHash('sha256').update(text).digest('hex').slice(0,digest.length) !== digest) {
    throw new Error('Catalog fingerprint mismatch: '+name);
  }
  const payload = JSON.parse(text);
  const items = Array.isArray(payload) ? payload : payload.items;
  if (!Array.isArray(items)) throw new Error('Invalid catalog records: '+name);
  return {text,items};
}
