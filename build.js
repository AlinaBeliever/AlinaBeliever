// Build script: merges data/prices.json and data/gallery.json into src/index.html
// and copies everything to dist/ for Netlify to publish. No external dependencies.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'data');

const prices = JSON.parse(fs.readFileSync(path.join(DATA, 'prices.json'), 'utf8'));
// gallery.json is a { items: [...] } object (not a bare array) — Pages CMS edits
// a "file" content type with one repeatable ("list") field, which needs a root key.
const gallery = JSON.parse(fs.readFileSync(path.join(DATA, 'gallery.json'), 'utf8')).items;

let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');

// ---------- small helpers ----------

// Replace the text between <!--BUILD:NAME--> ... <!--/BUILD:NAME--> with a plain
// value. The markers themselves are dropped from the output — they only need to
// survive in src/index.html (which build.js reads fresh every run, and never writes to).
function replaceHtmlMarker(str, name, value) {
  const re = new RegExp('<!--BUILD:' + name + '-->[\\s\\S]*?<!--\\/BUILD:' + name + '-->');
  if (!re.test(str)) throw new Error('Marker not found: ' + name);
  return str.replace(re, value);
}

// Same, for /*BUILD:NAME*/ ... /*/BUILD:NAME*/ (CSS comment markers)
function replaceCssMarker(str, name, value) {
  const re = new RegExp('/\\*BUILD:' + name + '\\*/[\\s\\S]*?/\\*\\/BUILD:' + name + '\\*/');
  if (!re.test(str)) throw new Error('CSS marker not found: ' + name);
  return str.replace(re, value);
}

// Replace the content of a whole block between its own start/end markers (markers dropped from output)
function replaceBlockMarker(str, name, newInnerHtml) {
  const re = new RegExp('<!--BUILD:' + name + '_START-->[\\s\\S]*?<!--BUILD:' + name + '_END-->');
  if (!re.test(str)) throw new Error('Block marker not found: ' + name);
  return str.replace(re, newInnerHtml);
}

function replaceCssBlockMarker(str, name, newInnerCss) {
  const re = new RegExp('/\\*BUILD:' + name + '_START\\*/[\\s\\S]*?/\\*BUILD:' + name + '_END\\*/');
  if (!re.test(str)) throw new Error('CSS block marker not found: ' + name);
  return str.replace(re, newInnerCss);
}

// Replace text content of the first element whose opening tag contains id="ID"
function setTextById(str, id, text) {
  const re = new RegExp('(<[^>]+id="' + id + '"[^>]*>)([^<]*)(<)');
  if (!re.test(str)) throw new Error('Element id not found: ' + id);
  return str.replace(re, (m, open, old, close) => open + escapeHtml(text) + close);
}

// Replace an attribute's value on the element whose opening tag contains id="ID"
function setAttrById(str, id, attr, value) {
  const re = new RegExp('(<[^>]*id="' + id + '"[^>]*' + attr + '=")[^"]*(")');
  if (!re.test(str)) throw new Error('Attribute not found for id ' + id + ': ' + attr);
  return str.replace(re, '$1' + value + '$2');
}

// Replace the single-quoted argument inside onclick="selectPlan('...')" on the element with id="ID"
function setSelectPlanArgById(str, id, value) {
  const re = new RegExp("(<[^>]*id=\"" + id + "\"[^>]*onclick=\"selectPlan\\(')[^']*('\\))");
  if (!re.test(str)) throw new Error('selectPlan button not found for id: ' + id);
  return str.replace(re, '$1' + value + '$2');
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---------- 1. Prices ----------

const PRICE_META = [
  { id: 'landing', kind: 'plan', ampSpanId: 'price-landing-amount', nameSpanId: 'tl-pr-landing', descSpanId: 'tl-pr-landing-note', cbId: 'plan-cb-landing', btnId: 'btn-order-landing', tKeyName: 'pr_landing', tKeyDesc: 'pr_landing_note', formPlanIndex: 1 },
  { id: 'landing_admin', kind: 'plan', ampSpanId: 'price-landing-admin-amount', nameSpanId: 'tl-pr-landing-admin', descSpanId: 'tl-pr-landing-admin-note', cbId: 'plan-cb-landing-admin', btnId: 'btn-order-landing-admin', tKeyName: 'pr_landing_admin', tKeyDesc: 'pr_landing_admin_note', formPlanIndex: 2 },
  { id: 'multi', kind: 'plan', ampSpanId: 'price-multi-amount', nameSpanId: 'tl-pr-multi', descSpanId: 'tl-pr-multi-note', cbId: 'plan-cb-multi', btnId: 'btn-order-multi', tKeyName: 'pr_multi', tKeyDesc: 'pr_multi_note', formPlanIndex: 8 },
  { id: 'multi_admin', kind: 'plan', ampSpanId: 'price-multi-admin-amount', nameSpanId: 'tl-pr-multi-admin', descSpanId: 'tl-pr-multi-admin-note', cbId: 'plan-cb-multi-admin', btnId: 'btn-order-multi-admin', tKeyName: 'pr_multi_admin', tKeyDesc: 'pr_multi_admin_note', formPlanIndex: 9 },
  { id: 'seo', kind: 'addon', ampSpanId: 'price-seo-amount', nameSpanId: 'tl-sup1-t', descSpanId: null, cbId: 'plan-cb-seo', btnId: 'btn-addon-seo', tKeyName: 'sup1_t', tKeyDesc: null, formPlanIndex: 3 },
  { id: 'speed', kind: 'addon', ampSpanId: 'price-speed-amount', nameSpanId: 'tl-sup2-t', descSpanId: null, cbId: 'plan-cb-speed', btnId: 'btn-addon-speed', tKeyName: 'sup2_t', tKeyDesc: null, formPlanIndex: 4 },
  { id: 'support', kind: 'addon', ampSpanId: 'price-support-amount', nameSpanId: 'tl-sup3-t', descSpanId: null, cbId: 'plan-cb-support', btnId: 'btn-addon-support', tKeyName: 'sup3_t', tKeyDesc: null, formPlanIndex: 5 },
  { id: 'bundle', kind: 'bundle', ampSpanId: 'price-bundle-amount', nameSpanId: 'tl-sup4-t', descSpanId: 'tl-sup4-save', cbId: 'plan-cb-bundle', btnId: 'btn-order-bundle', tKeyName: 'sup4_t', tKeyDesc: 'sup4_save', formPlanIndex: 6 }
];

function composeLabel(meta, item, lang) {
  const name = lang === 'uk' ? item.name_uk : item.name_en;
  const price = item.price;
  if (meta.kind === 'addon') {
    const prefix = lang === 'uk' ? 'Опція: ' : 'Option: ';
    return prefix + name + ' — ' + price + '€';
  }
  return name + ' — ' + price + '€';
}

// 1a. "from" price (meta description, og:description, hero) and Schema.org offers
const PLANS = PRICE_META.filter(m => m.kind === 'plan');
const planPrices = PLANS.map(m => prices[m.id].price);
const minPrice = Math.min(...planPrices);
html = html.replace(/Тарифи від \d+€/g, 'Тарифи від ' + minPrice + '€');
html = html.replace(/Prices from €\d+/g, 'Prices from €' + minPrice);
html = html.replace(/("priceRange": ")[^"]*(")/, '$1€' + minPrice + '–€' + Math.max(...planPrices) + '$2');
html = setTextById(html, 'tl-hero-price-amount', minPrice + ' €');
html = html.replace(/(hero_price_amount:\s*')\d+ €'/, '$1' + minPrice + " €'");
html = html.replace(/(hero_price_amount:\s*')€\d+'/, '$1€' + minPrice + "'");
for (const meta of PLANS) {
  html = replaceHtmlMarker(html, 'SCHEMA_PRICE_' + meta.id.toUpperCase(), prices[meta.id].price);
}

// 1b. static (Ukrainian, default-rendered) amounts / names / descriptions + checkbox values + onclick args
for (const meta of PRICE_META) {
  const item = prices[meta.id];
  const labelUk = composeLabel(meta, item, 'uk');
  // Add-ons/bundle are optional: their card and form checkbox may be removed
  // from the page, so only update whichever of them is still present.
  if (meta.kind !== 'plan' && !html.includes('id="' + meta.cbId + '"') && !html.includes('id="' + meta.ampSpanId + '"')) continue;
  if (meta.kind === 'plan' || html.includes('id="' + meta.cbId + '"')) {
    html = setAttrById(html, meta.cbId, 'value', labelUk);
    if (meta.kind === 'plan') html = setTextById(html, 'tl-plan-opt' + meta.formPlanIndex, labelUk);
  }
  if (meta.kind !== 'plan' && !html.includes('id="' + meta.ampSpanId + '"')) continue;
  html = setTextById(html, meta.ampSpanId, item.price + '€');
  html = setTextById(html, meta.nameSpanId, item.name_uk);
  if (meta.descSpanId && item.description_uk) {
    html = setTextById(html, meta.descSpanId, item.description_uk);
  }
  html = setSelectPlanArgById(html, meta.btnId, labelUk);
}

// 1c. the bilingual T.uk / T.en translation object (scoped, so same key names
//     in both languages don't clash with each other's values)
function updateI18nSlice(str, startMarker, endMarker, lang) {
  const re = new RegExp('(' + startMarker + ')([\\s\\S]*?)(' + endMarker + ')');
  const m = str.match(re);
  if (!m) throw new Error('i18n slice not found: ' + startMarker);
  let slice = m[2]; // markers (m[1]/m[3]) are intentionally dropped from the output below
  // Replace key:'...' (the old value may contain escaped quotes)
  const setKey = (key, val) => {
    const quoted = "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
    slice = slice.replace(new RegExp('\\b' + key + ":'(?:\\\\.|[^'\\\\])*'"), () => key + ':' + quoted);
  };
  for (const meta of PRICE_META) {
    const item = prices[meta.id];
    const nameVal = lang === 'uk' ? item.name_uk : item.name_en;
    setKey(meta.tKeyName, nameVal);
    if (meta.tKeyDesc) setKey(meta.tKeyDesc, lang === 'uk' ? item.description_uk : item.description_en);
    setKey('form_plan_' + meta.formPlanIndex, composeLabel(meta, item, lang));
  }
  return str.replace(re, () => slice);
}

html = updateI18nSlice(html, '/\\*BUILD:I18N_UK_START\\*/', '/\\*BUILD:I18N_UK_END\\*/', 'uk');
html = updateI18nSlice(html, '/\\*BUILD:I18N_EN_START\\*/', '/\\*BUILD:I18N_EN_END\\*/', 'en');

// ---------- 2. Gallery / portfolio ----------

const n = gallery.length;

function galleryItemHtml(item, index) {
  const num = index + 1;
  const numPad = String(num).padStart(2, '0');
  const totalPad = String(n).padStart(2, '0');
  const dots = Array.from({ length: n }, (_, i) => i === index ? '<span class="pdn-active"></span>' : '<span></span>').join('');
  const loading = index === 0 ? 'eager' : 'lazy';
  return (
    '<!-- Stack ' + num + ' — ' + escapeHtml(item.title_uk) + ' -->\n' +
    '<div class="port-stack-item">\n' +
    '<div class="port-stack-card">\n' +
    '<div class="port-split-info">\n' +
    '<div class="port-deco-num">' + numPad + '</div>\n' +
    '<div class="port-info-content">\n' +
    '<span class="port-info-num">' + numPad + ' / ' + totalPad + '</span>\n' +
    '<span class="port-info-cat" data-uk="' + escapeHtml(item.category_uk) + '" data-en="' + escapeHtml(item.category_en) + '">' + escapeHtml(item.category_uk) + '</span>\n' +
    '<p class="port-info-title" data-uk="' + escapeHtml(item.title_uk) + '" data-en="' + escapeHtml(item.title_en) + '">' + escapeHtml(item.title_uk) + '</p>\n' +
    '<a href="' + escapeHtml(item.link) + '" target="_blank" rel="noopener" class="port-info-visit"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg><span class="port-visit-text">Відкрити сайт</span></a>\n' +
    '</div>\n' +
    '</div>\n' +
    '<div class="port-split-photo"><img src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(item.alt_uk) + '" data-alt-uk="' + escapeHtml(item.alt_uk) + '" data-alt-en="' + escapeHtml(item.alt_en) + '" loading="' + loading + '"></div>\n' +
    '<div class="port-dots-nav">' + dots + '</div>\n' +
    '</div>\n' +
    '</div>\n'
  );
}

const galleryHtml = gallery.map(galleryItemHtml).join('\n');
html = replaceBlockMarker(html, 'GALLERY_ITEMS', galleryHtml);
html = replaceCssMarker(html, 'GALLERY_COUNT', n);

const zIndexCss = Array.from({ length: n }, (_, i) => '.port-stack-item:nth-child(' + (i + 1) + '){z-index:' + (i + 1) + ';}').join('\n');
html = replaceCssBlockMarker(html, 'GALLERY_ZINDEX', zIndexCss);

// ---------- 3. Write dist/ ----------

function copyRecursive(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, entry.name);
    const d = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

// ---------- sanity check: inline scripts must parse ----------
// A single syntax error (e.g. an unescaped apostrophe in a translation string)
// silently kills all page JS and leaves .reveal sections invisible — fail the
// build instead of deploying that.
{
  const scriptRe = /<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g;
  let m, i = 0;
  while ((m = scriptRe.exec(html))) {
    i++;
    try { new Function(m[1]); }
    catch (e) { throw new Error('Inline <script> #' + i + ' has a syntax error: ' + e.message); }
  }
}

fs.mkdirSync(DIST, { recursive: true });

// copy every file from src/ as-is (images, CSS, robots.txt, sitemap.xml, CNAME, etc.)
copyRecursive(SRC, DIST);

// overwrite index.html with the merged version
fs.writeFileSync(path.join(DIST, 'index.html'), html, 'utf8');

console.log('Build complete: dist/ written (' + n + ' gallery items, ' + Object.keys(prices).length + ' price entries).');
