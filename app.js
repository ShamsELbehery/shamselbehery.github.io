/* ==========================================================================
   مكتبة البيانات الجغرافية — منطق التطبيق
   --------------------------------------------------------------------------
   نفس معمارية المكتبة السابقة بالكامل:
     • قاموس مرادفات عربي/إنجليزي  (SYNS + معجم المستشار)  ثم توسيع كلمات البحث (altsOf)
     • ترجيح النتائج بأوزان لكل حقل      (scoreRecord)
     • تظليل مواضع التطابق                (hl)
     • تصفية بالمصدر + التصنيف + النطاق   (render)
     • تجميع الكروت تحت عناوين التصنيفات لما مفيش بحث
   الجديد:
     • زر DOWNLOAD في كل كرت (download.js) — ملف واحد كامل بكل مكونات المجموعة
     • لوحة تفاصيل تعرض كل معلومات المجموعة
     • اختيار «أحدث داتا / كل الداتا» في مستشار البيانات

   قاعدة صارمة: كل ما يُعرض في الكرت مقروء من الملف الفعلي نفسه أو من كتاب
   الداتا الجديد. لا يُولَّد أي نص من عند التطبيق — والمعلومة الغائبة لا تظهر.
   ========================================================================== */

'use strict';

/* ------------------------------------------------------------------ الحالة */
let DATA = [];
let META = {};
let curCat = 'all', curScope = 'all', curQ = '', curSrc = 'all';
let shown = 0, lastResults = [], deb = null;

/* -------------------------------------------------- قاموس المرادفات للبحث */
/* أداة بحث فقط — لا تُضيف أي معلومة لأي مجموعة، ولا تُعرض للمستخدم.        */
const SYNS = {
  'طرق': ['road', 'highway', 'street', 'طريق', 'fclass', 'شوارع', 'شارع'],
  'road': ['طرق', 'highway', 'شوارع'],
  'شوارع': ['طرق', 'street', 'road'],
  'سكك': ['railway', 'rail', 'قطار', 'train', 'مترو', 'حديدية'],
  'قطار': ['railway', 'سكك', 'مترو'],
  'مترو': ['metro', 'subway', 'سكك', 'railway'],
  'مطار': ['airport', 'airfield', 'مطارات'],
  'مطارات': ['airport', 'مطار', 'airfield'],
  'ميناء': ['port', 'harbor', 'موانئ'],
  'موانئ': ['port', 'harbor', 'ميناء'],
  'كبري': ['bridge', 'جسر', 'كباري', 'جسور'],
  'كباري': ['bridge', 'جسور', 'كبري'],
  'مياه': ['water', 'نيل', 'نهر', 'ترعة', 'ترع', 'قناة', 'river', 'lake', 'بحيرة', 'أنهار', 'مسطحات'],
  'نيل': ['river', 'nile', 'مياه', 'أنهار'],
  'أنهار': ['river', 'نهر', 'مياه', 'ترع'],
  'ترع': ['canal', 'irrigation', 'مياه', 'ترعة'],
  'مصارف': ['drain', 'drainage', 'مياه'],
  'حدود': ['boundary', 'admin', 'محافظة', 'محافظات', 'مركز', 'قسم', 'قرية', 'شياخة', 'إدارية'],
  'محافظات': ['governorate', 'admin', 'حدود', 'محافظة'],
  'إدارية': ['admin', 'حدود', 'boundary'],
  'سكان': ['population', 'census', 'تعداد', 'pop', 'إحصاء', 'ديموغرافيا'],
  'إحصاء': ['census', 'statistics', 'سكان'],
  'تضاريس': ['elevation', 'contour', 'كنتور', 'dem', 'srtm', 'ارتفاع', 'ارتفاعات'],
  'كنتور': ['contour', 'تضاريس'],
  'ارتفاعات': ['elevation', 'dem', 'تضاريس'],
  'جيولوجيا': ['geology', 'lithology', 'fault', 'صدع', 'جيولوجي'],
  'تربة': ['soil', 'تربه'],
  'معادن': ['mineral', 'mining', 'mrds', 'مناجم'],
  'حديد': ['iron', 'fe', 'معادن', 'mrds'],
  'ذهب': ['gold', 'au', 'معادن'],
  'بترول': ['oil', 'petroleum', 'gas', 'نفط'],
  'زراعة': ['agriculture', 'landuse', 'نبات', 'محاصيل'],
  'مباني': ['building', 'عمران', 'منشآت', 'مبان'],
  'مستشفيات': ['hospital', 'health', 'صحة', 'clinic', 'مستشفى', 'صحية'],
  'صحة': ['health', 'hospital', 'مستشفيات', 'صحية'],
  'مدارس': ['school', 'education', 'تعليم', 'ابتدائي', 'ثانوي', 'تعليمية'],
  'تعليم': ['education', 'school', 'مدارس', 'جامعة', 'تعليمية'],
  'مساجد': ['mosque', 'church', 'كنيسة', 'دير', 'معبد', 'عبادة', 'دينية'],
  'عبادة': ['mosque', 'church', 'مساجد', 'كنائس', 'دينية'],
  'فنادق': ['hotel', 'سياحة', 'resort', 'سياحية'],
  'سياحة': ['tourism', 'hotel', 'فنادق', 'معالم', 'سياحية'],
  'متاحف': ['museum', 'ثقافة', 'gallery', 'معالم'],
  'مطاعم': ['restaurant', 'cafe', 'مقاهي', 'مقاه'],
  'محكمة': ['court', 'حكومي', 'محاكم', 'حكومية'],
  'صيدلية': ['pharmacy', 'صيدليات', 'صحية'],
  'حديقة': ['park', 'garden', 'خضراء', 'ترفيه', 'مساحات'],
  'غطاء': ['landcover', 'غطاء أرضي', 'lulc', 'أرضي'],
  'استخدامات': ['landuse', 'land use', 'lulc', 'أراضي'],
  'رستر': ['raster', 'grid', 'tif', 'geotiff', 'نقطية'],
  'مرئيات': ['satellite', 'imagery', 'sentinel', 'landsat', 'صور فضائية', 'فضائية'],
  'مؤشرات': ['ndvi', 'ndwi', 'ndmi', 'ndsi', 'index', 'طيفية'],
  'طيفية': ['spectral', 'ndvi', 'مؤشرات'],
  'سواحل': ['coast', 'shoreline', 'بحار', 'شاطئ'],
  'بحرية': ['marine', 'bathymetry', 'أعماق', 'بحار'],
  'مدن': ['city', 'cities', 'مدينة', 'قرى', 'تجمعات', 'urban'],
  'قرى': ['village', 'مدن', 'تجمعات'],
  'اتصالات': ['telecom', 'tower', 'أبراج'],
  'مواصلات': ['transport', 'نقل', 'transit'],
  'مواقف': ['parking', 'وقود', 'fuel', 'station'],
  'محميات': ['protected', 'reserve', 'محمية', 'طبيعية'],
  'مصر': ['egypt', 'مصري', 'egy'],
  'سوريا': ['syria', 'سوري', 'syr'],
  'أفريقيا': ['africa', 'أفريقي', 'afr'],
  'عالمي': ['world', 'global', 'wld'],
  'الفيوم': ['fayoum', 'faiyum'],
  'القاهرة': ['cairo'],
  'شيب': ['shapefile', 'shp'],
  'قاعدة': ['geodatabase', 'gdb', 'database'],
  'kml': ['kmz', 'google earth'],
  'cad': ['dwg', 'dxf', 'autocad']
};

/* ------------------------------------------------ تطبيع عربي موحّد للبحث */
/* علامات الترقيم العربية (؟ ، ؛) داخل النطاق العربي نفسه، فلازم تُستبعد
   صراحةً وإلا فضلت ملتصقة بالكلمة ومنعت التطابق.                          */
function normAr(t) {
  if (!t) return '';
  return String(t).toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^ء-يa-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* تجريد خفيف لأداة التعريف: بحث «الحدود» لازم يلاقي «حدود إدارية» والعكس. */
function stemAr(w) {
  const m = w.match(/^(?:وال|فال|بال|كال|ال|لل)(.{3,})$/);
  return m ? m[1] : w;
}

/* حروف ربط بتتكرر في كل الأسماء — وجودها في السؤال مش معلومة */
const JOINERS = new Set(['في', 'من', 'الي', 'علي', 'عن', 'مع', 'او', 'the', 'of', 'in', 'and']);

/* كلمات أي نص بعد التطبيع والتجريد، محاطة بمسافات عشان المطابقة تبقى من أول الكلمة
   («بئر» ما تلاقيش «كبيرة»). الكلمة المعطوفة بتتكتب بالشكلين: «وطرق» و«طرق». */
function wordsOf(t) {
  const w = normAr(t).split(' ').filter(Boolean).map(stemAr);
  const extra = w.filter(x => /^و.{3,}$/.test(x)).map(x => x.slice(1));
  return ' ' + w.join(' ') + ' ' + (extra.length ? '| ' + extra.join(' ') + ' ' : '');
}

/* ------------------------------------------------------ توسيع كلمات البحث */
/* لكل كلمة: بدائلها من معجم المستشار (مفرد/جمع/إنجليزي) ومن SYNS.
   الكلمة المعروفة بتتطابق كاملة، وغير المعروفة (اسم أو جزء من اسم) من أول الكلمة. */
let VOCAB = null;
function buildVocab() {
  VOCAB = new Map();
  const link = (list, to) => list.map(x => normAr(x)).forEach(k => {
    if (!VOCAB.has(k)) VOCAB.set(k, new Set());
    to.forEach(v => VOCAB.get(k).add(v));
  });
  const group = words => { const n = words.map(x => normAr(x)); link(words, n); };
  ((window.ADVISOR && ADVISOR.INTENTS) || []).forEach(it => {
    group(it.base);
    it.spec.forEach(g => link(g.w, g.w.concat(g.n || []).map(x => normAr(x))));
  });
  for (const [k, v] of Object.entries(SYNS)) {
    link([k], [k].concat(v).map(x => stemAr(normAr(x))));
    link(v.filter(x => /^[a-z]/.test(x)), [stemAr(normAr(k))]);
  }
}
function altsOf(t) {
  if (!VOCAB) buildVocab();
  const known = VOCAB.get(t);
  if (!known) return [' ' + t];                              // من أول الكلمة
  return [...new Set([t, ...known])].map(x => ' ' + x + ' ');   // الكلمة كاملة
}

/* كلمات السؤال: كل كلمة (أو عبارة معروفة زي «سكة حديد») ومعاها بدائلها */
function queryTerms(q) {
  if (!VOCAB) buildVocab();
  const all = normAr(q).split(' ').filter(Boolean).map(stemAr);
  let words = all.filter(t => !JOINERS.has(t));
  if (!words.length) words = all;
  const terms = [];
  for (let i = 0; i < words.length;) {
    let n = Math.min(3, words.length - i);
    while (n > 1 && !VOCAB.has(words.slice(i, i + n).join(' '))) n--;
    terms.push(words.slice(i, i + n).join(' '));
    i += n;
  }
  return [...new Set(terms)].map(t => ({ t: t, alts: altsOf(t) }));
}

/* ------------------------------------------------------------ ترجيح النتائج */
/* بترجّع [عدد كلمات السؤال اللي ليها أثر في الملف، منها في الاسم (المرادف بنص)، الدرجة] */
function scoreRecord(r, terms) {
  let hit = 0, inName = 0, s = 0;
  for (const { t, alts } of terms) {
    const has = f => alts.some(a => f.indexOf(a) !== -1);
    const exact = r._nName.indexOf(' ' + t) !== -1;
    const name = exact || has(r._nName);
    const w = (exact ? 16 : name ? 10 : 0) + (has(r._nTopic) ? 8 : 0)
      + (has(r._nScope) ? 5 : 0) + (has(r._nFields) ? 3 : 0) + (has(r._nSamples) ? 3 : 0);
    if (w) hit++;
    if (name) inName += exact ? 1 : 0.5;
    s += w;
  }
  return [hit, inName, s];
}

/* الاسم كعبارة: من غير أداة التعريف وحروف الربط — «طرق مصر» = «الطرق في مصر» */
function phraseOf(t) {
  return ' ' + normAr(t).split(' ').filter(Boolean).map(stemAr).filter(w => !JOINERS.has(w)).join(' ') + ' ';
}

/* --------------------------------------------------------- تظليل التطابقات */
function esc(t) {
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* تصحيح كتابة «الكسبانة» في العرض فقط — المسارات والأسماء الأصلية كما هي */
function fx(t) {
  let out = String(t == null ? '' : t);
  const pairs = (window.CONFIG && CONFIG.DISPLAY_FIX) || [];
  for (const p of pairs) if (p && p[0]) out = out.split(p[0]).join(p[1]);
  return out;
}
/* أسماء المجلدات للعرض بعد التصحيح وبدون تكرار */
function fxList(arr) {
  const seen = [];
  (arr || []).forEach(x => { const v = fx(x); if (seen.indexOf(v) === -1) seen.push(v); });
  return seen;
}
/* مصدر معروف فعلًا؟ (المجهول لا يُعرض نهائيًا) */
function knownSource(r) {
  const v = String(r.source_name || '').trim();
  return !!v && v.indexOf('غير معروف') === -1;
}
/* اسم المصدر للعرض: لو الكتاب كاتب إنه ترجيح أو غير مؤكد، بيتقال صراحةً */
function sourceShown(r) {
  const b = String(r.source_basis || '');
  return r.source_name + (b.startsWith('غير مؤكد') ? ' (غير مؤكد)' : b.startsWith('ترجيح') ? ' (ترجيح)' : '');
}
/* المصدر في البحث: الجهة نفسها + الأسماء اللاتينية (Geofabrik، HWSD…)، من غير باقي الوصف */
function sourceWords(r) {
  const n = String(r.source_name || '');
  return n.split(' — ')[0] + ' ' + (n.match(/[A-Za-z][A-Za-z0-9&-]+/g) || []).join(' ');
}
/* أسباب تقييم الجودة للعرض: من غير عبارة «المصدر غير معروف» ومن غير أي
   معلومة عن الحقول (إخفاء عرض فقط — التقييم نفسه والبيانات كما هي) */
function basisShown(r) {
  return (r.quality_basis || []).filter(b => b.indexOf('غير معروف') === -1 && !/حقل|حقول/.test(b));
}
/* ترتيب الجودة: ممتازة ← جيدة جداً ← جيدة ← ضعيفة */
function qRank(r) { return (window.ADVISOR && ADVISOR.qualityRank) ? ADVISOR.qualityRank(r) : 0; }

/* نصّ التظليل: خانة بحث المكتبة افتراضيًا، ويُبدَّل مؤقتًا لطلب المستشار
   وقت بناء ألواحه حتى يُظلَّل ما سأل عنه المستخدم لا ما في خانة البحث.   */
let hlQuery = '';

function hl(t) {
  const src = hlQuery !== '' ? hlQuery : curQ;
  const words = String(src || '').trim().split(/\s+/).filter(p => p.length >= 2 && !JOINERS.has(normAr(p)));
  if (!words.length) return esc(t);
  const re = new RegExp('(' + words.sort((a, b) => b.length - a.length).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return String(t == null ? '' : t).split(re).map((x, i) => i % 2 ? '<mark>' + esc(x) + '</mark>' : esc(x)).join('');
}

/* -------------------------------------------------- تسميات وترتيب ثابتة */
let SRC_ORDER = ['SHP', 'GDB', 'RASTER', 'DEM', 'KML', 'CAD', 'MDB', 'TABLE', 'LAYER', 'PROJECT', 'ARCHIVE', 'DOC', 'IMAGE', 'ORPHAN'];

/* عائلة «المراجعة» (overprint) — ملفات رمزية ويتيمة ووثائق مرجعية */
const REVISION = new Set(['ORPHAN', 'LAYER', 'DOC', 'IMAGE', 'PROJECT']);

/* اختصار لاتيني للنطاق */
let SCOPE_ORDER = ['مصري', 'سوري', 'أفريقي', 'الشرق الأوسط', 'إقليمي', 'عالمي', 'غير محدد'];

/* --------------------------------------------------------- تجهيز البيانات */
function prepare() {
  for (const r of DATA) {
    r._nName    = wordsOf(r.name);
    r._nFull    = normAr(r.name);
    r._nPhrase  = phraseOf(r.name);
    r._nTopic   = wordsOf(r.topic + ' ' + (r.kind || '') + ' ' + (r.format || '') + ' ' + (r.source_label || '')
      + ' ' + (r.real || String(r.note || '').replace(/(?:،? ما عدا|(?:^|؛ )لا توجد بيانات في) .*$/, '')));   // المكان الناقص من الملف ما يتبحثش بيه
    r._nScope   = wordsOf(r.scope + ' ' + (r.scope_code || '') + ' ' + (r.scope_detail || '') + ' ' + fx(r.path || ''));
    r._nFields  = wordsOf((r.fields || []).join(' ') + ' ' + (r.layers || []).map(l => l.name).join(' ')
      + ' ' + (r.crs || '') + ' ' + (r.crs_epsg || '') + ' ' + (knownSource(r) ? sourceWords(r) : ''));
    r._nSamples = wordsOf(r.samples || '');
  }
}

/* ------------------------------------------------------- أزرار المصدر */
function buildSrcButtons() {
  const counts = {};
  DATA.forEach(r => { counts[r.source_type] = (counts[r.source_type] || 0) + 1; });
  let h = `<button class="src-btn ${curSrc === 'all' ? 'active' : ''}" data-src="all">الكل · ${DATA.length}</button>`;
  for (const s of SRC_ORDER) {
    if (!counts[s]) continue;
    const label = (META.source_labels && META.source_labels[s]) || s;
    h += `<button class="src-btn ${curSrc === s ? 'active' : ''}" data-src="${s}">`
       + `${esc(label)} · ${counts[s]}</button>`;
  }
  const box = document.getElementById('src-list');
  if (!box) return;            // قسم «المصدر» محذوف من الشريط الأيمن
  box.innerHTML = h;
  box.querySelectorAll('[data-src]').forEach(b => {
    b.onclick = () => { curSrc = b.dataset.src; curCat = 'all'; shown = 0; render(); };
  });
}

/* ---------------------------------------------------- أزرار التصنيفات */
function buildCatButtons() {
  const pool = curSrc === 'all' ? DATA : DATA.filter(r => r.source_type === curSrc);
  const counts = {};
  pool.forEach(r => { counts[r.topic] = (counts[r.topic] || 0) + 1; });

  let items = '';
  for (const c of (META.topic_order || [])) {
    const n = counts[c] || 0;
    if (!n) continue;
    items += `<button class="cat-btn ${curCat === c ? 'active' : ''}" data-cat="${esc(c)}">
        <span class="lbl">${esc(c)}</span><span class="cnt">${n}</span>
      </button>`;
  }

  const box = document.getElementById('cat-list');
  box.innerHTML = allRowHTML('cats', `<button class="cat-btn ${curCat === 'all' ? 'active' : ''}" data-cat="all">
        <span class="lbl">الكل</span><span class="cnt">${pool.length}</span></button>`)
    + `<div class="side-items" data-items="cats"${UI.cats ? '' : ' hidden'}>${items}</div>`;
  box.querySelectorAll('[data-cat]').forEach(b => {
    b.onclick = () => { curCat = b.dataset.cat; shown = 0; render(); };
  });
  wireListToggle(box);
}

/* ---------------------------------------- اللوحة الجانبية: فتح وغلق */
/* حالة الواجهة: القوائم (رأسيًا) + اللوحة كلها (أفقيًا) — تُحفظ في المتصفح */
const UI = { scope: true, cats: true, secScope: true, secCats: true, panel: true };
function loadUI() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('lib-ui') || 'null'); } catch (e) { /* file:// */ }
  if (saved) Object.assign(UI, saved);
  else if (window.matchMedia && window.matchMedia('(max-width: ' + 900 * (window.pageZoom || 1) + 'px)').matches) {
    // الموبايل: القسمين مطويين في الأول عشان النتائج تبان من غير نزول طويل
    UI.secScope = false; UI.secCats = false;
  }
  UI.panel = false;      // اللوحة مقفولة في كل فتحة وكل ريفريش، واللي عايزها يفتحها بنفسه
}
function saveUI() {
  try { localStorage.setItem('lib-ui', JSON.stringify(UI)); } catch (e) { /* file:// */ }
}

/* صف «الكل» مع سهم حقيقي يفتح ويغلق باقي القائمة تحته */
function allRowHTML(key, btn) {
  const open = !!UI[key];
  return `<div class="all-row">${btn}<button type="button" class="list-chev${open ? ' open' : ''}"
      data-list-toggle="${key}" aria-expanded="${open}"
      title="${open ? 'إخفاء القائمة' : 'إظهار القائمة'}" aria-label="${open ? 'إخفاء القائمة' : 'إظهار القائمة'}">
      <span aria-hidden="true"></span></button></div>`;
}
function wireListToggle(box) {
  box.querySelectorAll('[data-list-toggle]').forEach(t => {
    t.onclick = (e) => {
      e.stopPropagation();
      const key = t.dataset.listToggle;
      UI[key] = !UI[key];
      saveUI();
      const items = box.querySelector(`[data-items="${key}"]`);
      if (items) items.hidden = !UI[key];
      t.classList.toggle('open', UI[key]);
      t.setAttribute('aria-expanded', UI[key]);
      t.title = t.ariaLabel = UI[key] ? 'إخفاء القائمة' : 'إظهار القائمة';
    };
  });
}

function applyPanel() {
  document.body.classList.toggle('panel-closed', !UI.panel);
  const rail = document.getElementById('panel-open');
  if (rail) rail.hidden = UI.panel;
  const close = document.getElementById('panel-close');
  if (close) close.setAttribute('aria-expanded', UI.panel);
  for (const [k, v] of [['scope', UI.secScope], ['cats', UI.secCats]]) {
    const sec = document.querySelector(`.side-sec[data-sec="${k}"]`);
    if (!sec) continue;
    sec.classList.toggle('collapsed', !v);
    sec.querySelector('.side-body').hidden = !v;
    sec.querySelector('[data-sec-toggle]').setAttribute('aria-expanded', v);
  }
  updateDockHeight();
}

function initSidebar() {
  loadUI();
  document.querySelectorAll('[data-sec-toggle]').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.secToggle === 'scope' ? 'secScope' : 'secCats';
      UI[k] = !UI[k]; saveUI(); applyPanel();
    };
  });
  document.getElementById('panel-close').onclick = () => { UI.panel = false; saveUI(); applyPanel(); };
  document.getElementById('panel-open').onclick = () => { UI.panel = true; saveUI(); applyPanel(); };
  applyPanel();
}

/* ارتفاع شريط تنويه اللاب توب الثابت فوق خالص: على الموبايل والتابلت بس، وصفر على اللاب توب */
const noteH = () => document.querySelector('.use-bar').offsetHeight;

/* ارتفاع الجزء الثابت (التنويه + البحث + المستشار) — عشان القفز لأي نتيجة ما يتغطّاش تحته */
function updateDockHeight() {
  const dock = document.getElementById('top-dock');
  if (!dock) return;
  const stuck = getComputedStyle(dock).position === 'sticky';
  document.documentElement.style.setProperty('--note-h', noteH() + 'px');
  document.documentElement.style.setProperty('--dock-h', noteH() + (stuck ? dock.offsetHeight : 0) + 'px');
}

/* مكان العنصر من أول الشاشة بوحدات التصميم. أرقام الشاشة نفسها (زي التمرير) بتتقسم على زوم الفتح. */
function topOf(el) {
  const b = el.getBoundingClientRect();
  return b.top * el.offsetWidth / (b.width || 1);
}

/* ------------------------------------ حركة البحث والمستشار مع التمرير */
/* نازل  : خانة البحث بتطلع مع التمرير لحد ما تختفي، والمستشار بيفضل ثابت ويصغّر سنة.
   واقف  : كل حاجة بتفضل زي ما هي.
   طالع  : المستشار بيرجع لمكانه ومقاسه، وخانة البحث بتنزل وتظهر تاني.              */
const ADV_SHRINK = 0.07;                 // أقصى تصغير للمستشار: 7%
function initDockMotion() {
  const dock = document.getElementById('top-dock');
  const fitBox = document.getElementById('adv-fit');
  const head = dock ? dock.querySelector('header') : null;
  if (!dock || !fitBox || !head) return;
  const calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  const pageY = () => Math.max(0, Math.min(window.scrollY,
    document.documentElement.scrollHeight - window.innerHeight)) / (window.pageZoom || 1);
  /* المسافة اللي اتمرّرت بعد ما الجزء ده ثبت أعلى الشاشة (0 لو لسه في مكانه الطبيعي) */
  const past = () => getComputedStyle(dock).position !== 'sticky' ? 0
    : Math.max(0, noteH() - topOf(dock.parentElement));

  let lastY = pageY(), goal = 0, now = 0, raf = 0, stamp = 0;

  const paint = () => {
    dock.style.setProperty('--adv-h', fitBox.offsetHeight);
    dock.style.setProperty('--hide', now.toFixed(2));
    dock.style.setProperty('--fit', (1 - ADV_SHRINK * now / (head.offsetHeight || 1)).toFixed(4));
  };
  const step = t => {
    const dt = Math.min(64, Math.max(1, t - stamp));
    stamp = t;
    const lim = past();
    goal = Math.min(goal, lim);
    now += (goal - now) * (calm.matches ? 1 : 1 - Math.exp(-dt / 55));
    if (Math.abs(goal - now) < 0.4) now = goal;
    now = Math.min(now, lim);
    paint();
    raf = now === goal ? 0 : requestAnimationFrame(step);
  };
  const aim = v => {
    goal = Math.max(0, Math.min(v, head.offsetHeight, past()));
    if (!raf && goal !== now) { stamp = performance.now(); raf = requestAnimationFrame(step); }
  };

  window.addEventListener('scroll', () => {
    const y = pageY(), dy = y - lastY;
    lastY = y;
    if (dy) aim(goal + dy);
  }, { passive: true });
  window.addEventListener('resize', () => { lastY = pageY(); aim(goal); paint(); });
  /* لو حد وصل لخانة البحث بالكيبورد وهي مختفية، تظهر فورًا */
  head.addEventListener('focusin', () => aim(0));
  head.addEventListener('input', () => aim(0));
  paint();
}

/* -------------------------------------------------------- رابط التحميل */
function hasBase() {
  return !!((window.CONFIG && CONFIG.DOWNLOAD_BASE) || '');
}

/* العدد مع المعدود: «عنصر واحد» · «عنصرين» · «7 عناصر» · «23,106 عنصر» */
function counted(n, text, one, two, few, many) {
  return n === 1 ? one : n === 2 ? two : `${text} ${(n % 100 >= 3 && n % 100 <= 10) ? few : many}`;
}
function countItems(n) { return counted(n, Number(n).toLocaleString('en'), 'عنصر واحد', 'عنصرين', 'عناصر', 'عنصر'); }

/* وصف ملف التحميل — من قائمة الملفات الفعلية للمجموعة */
function dlNote(r) {
  const n = (r.dl && r.dl.files) ? r.dl.files.length : 0;
  if (!r.dl) return '';
  if (r.dl.mode === 'direct') return 'ملف واحد — تحميل مباشر';
  if (r.source_type === 'GDB') return `قاعدة .gdb كاملة بتركيبها الداخلي (${counted(n, n, 'ملف واحد', 'ملفين', 'ملفات', 'ملف')})`;
  if (r.dl.files[0].z.includes('/')) return `المجلد كامل بكل ملفاته (${counted(n, n, 'ملف واحد', 'ملفين', 'ملفات', 'ملف')})`;   // شبكة TIN أو ESRI Grid: مجلد، مالوش ملف رئيسي
  return `الملف الرئيسي + ${counted(n - 1, n - 1, 'ملف مرافق واحد', 'ملفين مرافقين', 'ملفات مرافقة', 'ملف مرافق')}`;
}

/* محتوى الملف لما اسمه ما يوصفوش (من الكتاب) */
const contentOf = r => [r.real, r.note].filter(Boolean).join('؛ ');

/* ------------------------------------------------------------- بناء اللوح */
/*
   opts.idPrefix : بادئة مُعرِّف لوحة التفاصيل — تمنع تكرار الـ id لما يظهر
                   نفس اللوح في الشبكة وفي نتائج المستشار معًا.
   opts.best     : اللوح هو الترشيح الأول — يتوشّح بشريط «الأنسب».
   opts.rank     : رقم ترتيب المرشّح (يظهر على ألواح باقي المرشّحين).
*/
function cardHTML(r, opts) {
  opts = opts || {};
  const pfx = opts.idPrefix || 'd-';
  const rev = REVISION.has(r.source_type);

  const stamps = [];
  stamps.push(`<span class="stamp stamp-scope">${hl(r.scope)}${r.scope_code ? ' ' + esc(r.scope_code) : ''}</span>`);
  stamps.push(`<span class="stamp ${rev ? 'stamp-rev' : 'stamp-src'}">${esc(r.source_label)}</span>`);
  if (r.geom)        stamps.push(`<span class="stamp stamp-geom">${esc(r.geom)}</span>`);
  if (r.count_raw && r.count_raw !== '—')
    stamps.push(`<span class="stamp stamp-num">${esc(countItems(r.count))}</span>`);
  if (r.raster_dims) stamps.push(`<span class="stamp stamp-num">${esc(r.raster_dims)}</span>`);
  if (r.size)        stamps.push(`<span class="stamp stamp-num">${esc(r.size)}</span>`);
  if (r.year && r.year !== 'غير موثَّقة')
    stamps.push(`<span class="stamp stamp-num">${esc(r.year.split('(')[0].trim())}</span>`);

  const layersLine = (r.layers && r.layers.length > 1)
    ? `<div class="plate-fields">الطبقات (${r.layers.length}) &nbsp;${hl(r.layers.slice(0, 6).map(l => l.name).join(' · '))}${r.layers.length > 6 ? ' …' : ''}</div>`
    : '';

  const usageLine = (r.uses && r.uses.length)
    ? `<div class="plate-usage"><ol>${r.uses.map(u => '<li>' + hl(u) + '</li>').join('')}</ol></div>`
    : '';

  const dlBtn = hasBase()
    ? `<button class="btn-dl" data-dl="${esc(r.code)}" title="${esc(dlNote(r))}">DOWNLOAD</button>`
    : `<button class="btn-dl disabled" data-nolink="1" title="لم تُرفع ملفات الداتا بعد">DOWNLOAD</button>`;

  const ribbon = opts.best
    ? '<div class="plate-best-ribbon">الأنسب والأكثر ترجيحًا</div>' : '';
  const rankChip = opts.rank
    ? `<span class="plate-rank">${opts.rank}</span>` : '';
  const srcChip = opts.showSrc
    ? `<span class="adv-src" title="المجلد الفعلي للملف">${esc(fx(r.tier))}</span>` : '';

  return `<article class="plate${rev ? ' rev' : ''}${opts.best ? ' plate-best' : ''}"
           data-code="${esc(r.code)}">
    ${ribbon}
    <div class="plate-head">
      <h3 class="plate-name"><span class="fit">${rankChip}${hl(r.name)}${srcChip}</span></h3>
    </div>
    <div class="plate-stamps">${stamps.join('')}</div>
    <div class="plate-body">
      <div class="plate-topic"><span class="k">الموضوع</span> &nbsp;${hl(r.topic || '—')}</div>
      ${contentOf(r) ? `<div class="plate-src"><span class="k">${r.real ? 'المحتوى الفعلي' : 'تفصيل المحتوى'}</span> &nbsp;${hl(contentOf(r))}</div>` : ''}
      ${layersLine}
      ${knownSource(r) ? `<div class="plate-src"><span class="k">مصدر البيانات</span> &nbsp;${hl(sourceShown(r))}</div>` : ''}
      ${usageLine}
    </div>
    ${gradeHTML(r)}
    <div class="dl-note">${esc(r.dl ? r.dl.name : '')} — ${esc(dlNote(r))}</div>
    <div class="plate-actions">
      ${dlBtn}
      <button class="btn-more" data-more="${esc(r.code)}">التفاصيل</button>
    </div>
    <div class="details" id="${esc(pfx)}${esc(r.code)}" hidden></div>
  </article>`;
}

/* جودة البيانات — أربع درجات حصرًا، والتقديري موضّح صراحةً */
const GRADES = { 'ممتازة': 4, 'جيدة جداً': 3, 'جيدة': 2, 'ضعيفة': 1 };
function gradeHTML(r) {
  const g = r.quality_grade;
  if (!g) return '';
  const lvl = GRADES[g] || 0;
  const pips = [1, 2, 3, 4].map(i => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('');
  return `<div class="plate-grade g${lvl}" title="${esc(basisShown(r).join(' · '))}">
      <span class="k">جودة البيانات</span>
      <span class="pips" aria-hidden="true">${pips}</span>
      <b>${esc(g)}</b>${r.quality_estimated ? '<span class="est">تقديري — المعلومات المتاحة محدودة</span>' : ''}
    </div>`;
}

/* ------------------------------------------------- مقاس العنوان على قد مربعه */
/* المربع ثابت، والعنوان القصير خطه بيكبر لحد أكبر خط، والطويل بيصغر لحد ما يدخل فيه.
   والعنوان اللي مش هيدخل حتى بأصغر خط (نسخ تالفة ومكررة أساميها طويلة جدًا) مربعه هو اللي بيطول.
   كل العناوين بتتقاس مع بعض، والمقاسات بنص بكسل. */
const TITLE_MIN = 11, TITLE_MAX = 18, TITLE_EDGE = 6;      // أصغر وأكبر خط، وحافة الفريم من فوق وتحت
const titleSizes = new Map();                              // اللي اتقاس قبل كده ما يتقاسش تاني
function fitTitles(box) {
  box.fitWidth = box.clientWidth;
  box.querySelectorAll('.plate-name.tall').forEach(h => h.classList.remove('tall'));
  const all = Array.from(box.querySelectorAll('.plate-name'), h => {
    const t = h.firstElementChild;
    return { h, t, lo: TITLE_MIN * 2, hi: TITLE_MAX * 2,
      key: [h.clientWidth, h.clientHeight, window.devicePixelRatio, t.innerHTML].join('|') };
  });
  if (!all.length || !box.fitWidth) return;

  /* ارتفاع السطر = ارتفاع الحروف الفعلي في الخط الموجود على الجهاز */
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '700 100px ' + getComputedStyle(all[0].h).fontFamily;
  const ink = ctx.measureText('أجع');
  box.style.setProperty('--title-line', Math.max(1, (ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent) / 100).toFixed(2));

  const size = (a, fs) => { a.fs = fs; a.h.style.fontSize = fs / 2 + 'px'; };
  const fits = a => a.t.offsetHeight <= a.h.clientHeight - TITLE_EDGE && a.t.scrollWidth <= a.t.clientWidth;
  let todo = all.filter(a => !titleSizes.has(a.key));
  todo.forEach(a => size(a, a.hi));
  while (todo.length) {
    todo.forEach(a => { a.ok = fits(a); });
    todo = todo.filter(a => {
      if (a.ok) a.lo = a.fs; else a.hi = a.fs;
      if (a.hi - a.lo > 1) return true;
      titleSizes.set(a.key, a.lo);
      return false;
    });
    todo.forEach(a => size(a, (a.lo + a.hi) >> 1));
  }
  all.forEach(a => size(a, titleSizes.get(a.key)));
  all.filter(a => a.fs === TITLE_MIN * 2 && !fits(a)).forEach(a => a.h.classList.add('tall'));
}

/* ------------------------------------------------- تفعيل أزرار الألواح */
/* تُستخدم لألواح الشبكة الرئيسية ولألواح المستشار معًا، فالسلوك واحد في
   المكانين ولا يتكرّر الكود.                                              */
function wirePlates(container) {
  if (!container) return;
  fitTitles(container);

  container.querySelectorAll('[data-more]').forEach(b => {
    b.onclick = () => {
      const code = b.dataset.more;
      /* البحث نسبيًا داخل اللوح نفسه لا بالمُعرِّف، لأن اللوح الواحد ممكن
         يظهر في الشبكة وفي نتائج المستشار في نفس الوقت.                  */
      const plate = b.closest('.plate');
      const box = plate ? plate.querySelector('.details') : null;
      const rec = DATA.find(x => x.code === code);
      if (!box || !rec) return;
      if (box.hidden) {
        if (!box.innerHTML) { box.innerHTML = detailsHTML(rec); wireParts(box, rec); }
        box.hidden = false; b.textContent = 'إخفاء';
      } else { box.hidden = true; b.textContent = 'التفاصيل'; }
    };
  });

  container.querySelectorAll('[data-dl]').forEach(b => {
    b.onclick = () => startDownload(b);
  });

  container.querySelectorAll('[data-nolink]').forEach(b => {
    b.onclick = () => alert(
      'ملفات الداتا لسه مترفعتش على الإنترنت.\n\n' +
      'افتح ملف  config.js  وحط رابط الاستضافة في السطر DOWNLOAD_BASE،\n' +
      'وكل أزرار DOWNLOAD هتشتغل فورًا.\n\n' +
      'التفاصيل في:  طريقة_رفع_المكتبة.docx'
    );
  });
}

/* ------------------------------------------------------------- التحميل */
async function startDownload(btn) {
  if (btn.classList.contains('busy')) return;
  const rec = DATA.find(x => x.code === btn.dataset.dl);
  const plate = btn.closest('.plate');
  if (!rec || !plate || !window.DL) return;

  let box = plate.querySelector('.dl-progress');
  if (!box) {
    box = document.createElement('div');
    box.className = 'dl-progress';
    plate.querySelector('.plate-actions').before(box);
  }
  box.classList.remove('err');
  btn.classList.add('busy'); btn.textContent = '…';
  box.textContent = `جارٍ تجهيز ${rec.dl.name}…`;
  try {
    const how = await DL.start(rec, { progress: f => { btn.textContent = Math.floor(f * 100) + '%'; } });
    box.textContent = `بدأ تحميل ${rec.dl.name} — هتلاقيه في مجلد التنزيلات (Downloads).`
      + (how === 'zip' ? ' فُكّ الضغط واستخدمه في ArcGIS Pro مباشرة.' : '');
  } catch (e) {
    box.classList.add('err');
    box.textContent = 'تعذّر التحميل: ' + (e && e.message ? e.message : e);
  } finally {
    btn.classList.remove('busy'); btn.textContent = 'DOWNLOAD';
  }
}

/* ملف واحد من مكونات المجموعة (من «التفاصيل») */
function wireParts(box, rec) {
  box.querySelectorAll('[data-part]').forEach(a => {
    a.onclick = async (e) => {
      e.preventDefault();
      if (a.dataset.busy) return;
      a.dataset.busy = '1';
      let note = a.nextElementSibling;
      if (!note || !note.classList.contains('part-note')) {
        note = document.createElement('span');
        note.className = 'part-note';
        a.after(note);
      }
      const say = t => { note.textContent = ' — ' + t; };
      say('جارٍ التحميل…');
      try {
        await DL.part(rec, a.dataset.part, { progress: f => say(`جارٍ التحميل ${Math.round(f * 100)}%`) });
        say('اتحمّل في مجلد التنزيلات (Downloads)');
      } catch (err) {
        say(err && err.message ? err.message : String(err));
      }
      delete a.dataset.busy;
    };
  });
}

/* ------------------------------------------------------- لوحة التفاصيل */
function detailsHTML(r) {
  const rows = [];
  const add = (k, v, ltr) => {
    if (v === null || v === undefined || v === '' ||
        (Array.isArray(v) && !v.length)) return;
    const val = Array.isArray(v) ? v.join('، ') : v;
    rows.push(`<div class="drow"><div class="dkey">${esc(k)}</div>
      <div class="dval${ltr ? ' ltr' : ''}">${hl(val)}</div></div>`);
  };
  const addHTML = (k, html, ltr) => {
    rows.push(`<div class="drow"><div class="dkey">${esc(k)}</div>
      <div class="dval${ltr ? ' ltr' : ''}">${html}</div></div>`);
  };

  add('الاسم على القرص', r.name);
  add('نوع البيانات والصيغة', [r.kind, r.format].filter(Boolean).join(' / '));
  add('الموضوع', r.topic);
  add(r.real ? 'المحتوى الفعلي' : 'تفصيل المحتوى', contentOf(r));
  add('نوع الجيومتري', r.geom);
  add('عدد العناصر', r.count_raw !== '—' ? r.count_raw : '');
  if (r.layers && r.layers.length)
    add(`الطبقات داخل القاعدة (${r.layers.length})`,
        r.layers.map(l => `${l.name} — ${l.geom || 'جدول'}${l.count ? ' · ' + countItems(l.count) : l.count === 0 ? ' · فارغة' : ''}`).join(' | '));
  add('الأبعاد النقطية', r.raster_dims);
  add('دقة الخلية', r.cell_size, true);
  add('النطاق الجغرافي', [r.scope_code ? `${r.scope} (${r.scope_code})` : r.scope, r.scope_detail].filter(Boolean).join(' · '));
  add('نظام الإحداثيات', [r.crs, r.crs_epsg].filter(Boolean).join(' / '), true);
  add('الإطار المكاني', r.extent, true);
  add('سنة البيانات', r.year);
  if (knownSource(r))
    add('مصدر البيانات', r.source_name + (!r.source_basis ? '' : /^(ترجيح|غير مؤكد)/.test(r.source_basis) ? ' · ' + r.source_basis : ' · الدليل: ' + r.source_basis));
  if (r.source_urls && r.source_urls.length)
    addHTML('رابط المصدر', r.source_urls.map(u =>
      `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`).join('<br>'), true);
  add('جودة البيانات', (r.quality_grade || '') + (r.quality_estimated ? ' — تقديري' : '')
      + (basisShown(r).length ? ' · الأساس: ' + basisShown(r).join('، ') : ''));
  if (r.bbox) add('التغطية المكانية (درجات)', `غرب ${r.bbox[0]} · جنوب ${r.bbox[1]} · شرق ${r.bbox[2]} · شمال ${r.bbox[3]}`, true);
  add('مكان الحفظ', fx(r.path));
  add('حالة الملف (من الكتاب)', fx(r.status));
  add('اسم الملف', r.filename, true);
  const comps = (r.dl && r.dl.files ? r.dl.files.map(f => f.z) : []).filter(z => z !== r.filename);
  if (comps.length)
    add(`الملفات المرافقة (${comps.length})`, comps.slice(0, 60).concat(comps.length > 60 ? ['…'] : []), true);
  add('الحجم الكلي للمجموعة', r.size);
  if (r.uses && r.uses.length)
    add('تقدر تستخدمه في', r.uses.map((u, i) => `${i + 1}. ${u}`).join(' · '));
  add('ملف التحميل', `${r.dl.name} — ${dlNote(r)}`);
  if (hasBase() && window.DL && r.dl && r.dl.files.length > 1) {
    const list = r.dl.files.slice(0, 80).map(f =>
      `<a class="file-link" href="${esc(DL.saveURL(r))}" data-part="${esc(f.z)}">${esc(f.z)}</a>`).join('<br>');
    addHTML('تحميل كل ملف لوحده', list + (r.dl.files.length > 80 ? '<br>…' : ''), true);
  }

  return rows.join('');
}

/* ---------------------------------------------------------------- العرض */
function render() {
  showLinks(false);
  const q = curQ.trim();
  let res = DATA;
  if (q) {
    /* لازم الملف يكون فيه أثر لكل كلمات السؤال؛ ولو مفيش ولا ملف كده، فالأقرب (أكبر عدد كلمات).
       الترتيب: اسم مطابق للعبارة ← اسم بيبدأ بيها ← العبارة (كلمتين فأكتر) داخل الاسم ← عدد الكلمات في الاسم ← الجودة. */
    const terms = queryTerms(q);
    const full = normAr(q);
    const phrase = phraseOf(q);
    const inside = phrase.trim().indexOf(' ') !== -1 ? 1 : 0;
    let most = 0;
    res.forEach(r => {
      [r._h, r._w, r._s] = scoreRecord(r, terms);
      r._t = r._nFull === full ? 4 : phrase.trim() === '' ? 0 : r._nPhrase === phrase ? 3 : r._nPhrase.indexOf(phrase) === 0 ? 2 : r._nPhrase.indexOf(phrase) > 0 ? inside : 0;
      most = Math.max(most, r._h);
    });
    res = res.filter(r => r._h > 0 && r._h === most);
  }
  if (curCat !== 'all')   res = res.filter(r => r.topic === curCat);
  if (curSrc !== 'all')   res = res.filter(r => r.source_type === curSrc);
  if (curScope === 'winner')      res = res.filter(r => r.winner);
  else if (curScope !== 'all')    res = res.filter(r => r.scope === curScope);

  if (q) {
    const layer = r => r.is_layer === false || r.usable === false ? 0 : 1;      // طبقة جاهزة قبل الرمزية والوثائق والتالف
    res = res.slice().sort((a, b) => b._t - a._t || b._w - a._w || layer(b) - layer(a)
      || (b.winner ? 1 : 0) - (a.winner ? 1 : 0) || qRank(b) - qRank(a) || b._s - a._s);
  } else {
    /* بدون بحث: نفس ترتيب التصنيفات، وداخل كل تصنيف بالجودة */
    const order = META.topic_order || [];
    const ti = t => { const i = order.indexOf(t); return i === -1 ? 9999 : i; };
    res = res.map((r, i) => [r, i]).sort((A, B) =>
      ti(A[0].topic) - ti(B[0].topic) || qRank(B[0]) - qRank(A[0]) || A[1] - B[1]).map(x => x[0]);
  }

  lastResults = res;

  /* اللحظة المؤلَّفة الوحيدة: إعادة ختم عدّاد النتائج */
  const cEl = document.getElementById('count');
  const newCount = res.length.toLocaleString('ar-EG');
  if (cEl.textContent !== newCount) {
    cEl.textContent = newCount;
    cEl.classList.remove('stamped');
    void cEl.offsetWidth;
    cEl.classList.add('stamped');
  }

  buildSrcButtons();
  buildCatButtons();

  const grid = document.getElementById('grid');
  if (!res.length) {
    grid.innerHTML = '<div class="empty"><div class="big">&#8709;</div>'
      + '<p>مفيش نتيجة مطابقة — جرّب كلمة تانية من اسم الملف</p></div>';
    document.getElementById('more-bar').innerHTML = '';
    return;
  }

  shown = Math.min(res.length, shown || CONFIG.PAGE_SIZE);
  const slice = res.slice(0, shown);

  let html = '';
  if (!q && curCat === 'all') {
    const byCat = {};
    slice.forEach(r => { (byCat[r.topic] = byCat[r.topic] || []).push(r); });
    for (const c of (META.topic_order || [])) {
      if (!byCat[c]) continue;
      html += `<h2 class="cat-header"><span>${esc(c)}</span></h2>`;
      html += byCat[c].map(cardHTML).join('');
    }
  } else {
    html = slice.map(cardHTML).join('');
  }
  grid.innerHTML = html;
  grid.classList.remove('settling');
  void grid.offsetWidth;
  grid.classList.add('settling');

  wirePlates(grid);

  const mb = document.getElementById('more-bar');
  mb.innerHTML = (shown < res.length)
    ? `<button class="btn-more" id="more-btn">اعرض المزيد (${(res.length - shown).toLocaleString('ar-EG')} متبقية)</button>`
    : '';
  const mbtn = document.getElementById('more-btn');
  if (mbtn) mbtn.onclick = () => { shown += CONFIG.PAGE_SIZE; render(); };
}

/* ------------------------------------------------------- بناء الترويسة */
function setScope(sv) {
  curScope = sv;
  document.querySelectorAll('#scope-list [data-s]').forEach(x =>
    x.classList.toggle('active', x.dataset.s === sv));
}

function buildScopeList() {
  const codes = META.scope_codes || {};
  let items = '';
  for (const s of SCOPE_ORDER) {
    const n = (META.by_scope || {})[s];
    if (!n) continue;
    items += `<button class="cat-btn scope-opt" data-s="${esc(s)}">
        <span class="lbl">${esc(s)}${codes[s] ? ' <span class="code">' + esc(codes[s]) + '</span>' : ''}</span>
        <span class="cnt">${n}</span></button>`;
  }
  items += `<button class="cat-btn scope-opt" data-s="winner">
      <span class="lbl">المُوصى بها فقط</span><span class="cnt">${META.winners}</span></button>`;
  const box = document.getElementById('scope-list');
  box.innerHTML = allRowHTML('scope', `<button class="cat-btn scope-opt active" data-s="all">
      <span class="lbl">الكل</span><span class="cnt">${META.total}</span></button>`)
    + `<div class="side-items" data-items="scope"${UI.scope ? '' : ' hidden'}>${items}</div>`;
  box.querySelectorAll('[data-s]').forEach(b => {
    b.onclick = () => { setScope(b.dataset.s); shown = 0; render(); };
  });
  wireListToggle(box);
}

function buildHeader() {
  document.title = CONFIG.TITLE;
  if (META.src_order) SRC_ORDER = META.src_order;
  if (META.scope_order) SCOPE_ORDER = META.scope_order;

  const q = document.getElementById('q');
  q.placeholder = CONFIG.SEARCH_PLACEHOLDER;

  // النطاق الجغرافي — في اللوحة الجانبية، بنفس خياراته وأسمائه
  buildScopeList();

  // شريط تنبيه الرفع
  const banner = document.getElementById('banner');
  if (!CONFIG.DOWNLOAD_BASE) {
    banner.innerHTML = '<div class="banner-in">'
      + '<b>ملفات الداتا لسه مترفعتش.</b> المكتبة شغّالة بالكامل، وأزرار '
      + 'DOWNLOAD معطّلة مؤقتًا. بعد الرفع، حط رابط الاستضافة في سطر <code>DOWNLOAD_BASE</code> في ملف '
      + '<code>config.js</code> وهتشتغل كلها فورًا.</div>';
  } else {
    banner.hidden = true;
  }
}

/* ------------------------------------------------------------ نهار / ليل */
/* المشهد المؤكَّد أن الاثنين متساويان، فالافتراضي من تفضيل النظام مع تجاوز يدوي */
/* المكتبة بتفتح دايمًا بوضع الليل على أي جهاز. اللي عايز النهار يدوس الزرار، ومع أي ريفريش أو فتحة جديدة بترجع ليل. */
function initTheme() {
  applyTheme('night');
  document.getElementById('theme-btn').onclick = () =>
    applyTheme(document.documentElement.dataset.theme === 'night' ? 'day' : 'night');
}

function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const b = document.getElementById('theme-btn');
  if (b) b.textContent = t === 'night' ? 'نهار' : 'ليل';
}

/* ================================================== مستشار البيانات (AI) == */
/* واجهة المستشار — الحساب كله في advisor.js، وده العرض والشرح.              */

function num(n) { return (n || 0).toLocaleString('ar-EG'); }

/* اختيار مصدر البيانات للمستشار — إجباري قبل عرض أي ترشيح */
let advMode = '';
let advShown = 0;
const ADV_STEP = 24;

/* اسم زرار الاختيار زي ما هو مكتوب عليه بالظبط: كل رسايل المستشار بتاخده من هنا */
function modeLabel(m) { return m === 'latest' ? 'أحدث داتا' : m === 'all' ? 'داتا بتاريخ جديد وقديم ( الكل )' : ''; }
function modeSources(m) {
  const cfg = (window.CONFIG && CONFIG.ADVISOR_SOURCES) || META.advisor_sources || {};
  return cfg[m] || [];
}

function renderAdvice(res) {
  showLinks(false);
  const box = document.getElementById('adv-out');
  const srcTxt = fxList(modeSources(res.mode)).join(' + ');

  if (res.empty) {
    box.innerHTML = `<div class="adv-none">
      <b>مفيش ملفات مناسبة للطلب ده${res.req && res.req.place ? ' بتغطي «' + esc(res.req.place.n) + '»' : ''} في «${esc(modeLabel(res.mode))}».</b><br>
      المستشار راجع الملفات الموجودة فعلًا في: ${esc(srcTxt)} — ومش بيرشّح أي ملف من
      مصدر غير مسموح بيه في الاختيار ده. جرّب صياغة تانية${res.mode === 'latest' ? '، أو اختار «' + modeLabel('all') + '»' : ''}.
    </div>`;
    box.hidden = false;
    return;
  }

  const w = res.winner;
  const r = w.rec;
  const req = res.req;

  const prevHl = hlQuery;
  hlQuery = req.text || '';

  const bestPlate = cardHTML(r, { idPrefix: 'adv-d-', best: true, showSrc: true });
  const limit = res.mode === 'all' ? (advShown || ADV_STEP) : res.runners.length;
  const runnerPlates = res.runners.slice(0, limit)
    .map((t, i) => cardHTML(t.rec, { idPrefix: 'adv-d-', rank: i + 2, showSrc: true }))
    .join('');
  const left = res.runners.length - Math.min(limit, res.runners.length);

  hlQuery = prevHl;

  box.innerHTML = `
    ${res.scopeFallback ? `<div class="adv-warn">
      مفيش ولا ملف نطاقه <b>${esc(res.scopeFallback)}</b> يخدم الطلب ده في «${esc(modeLabel(res.mode))}»،
      فالترشيح اللي تحت من نطاق مختلف — خُد بالك من ده قبل ما تستخدمه.
    </div>` : ''}

    <div class="adv-best-wrap">
      ${bestPlate}
      <div class="adv-actions">
        <button class="adv-go" data-goto="${esc(r.code)}">افتح لوحه في المكتبة</button>
      </div>
    </div>

    ${res.runners.length ? `
      <div class="adv-grid">${runnerPlates}</div>
      ${left > 0 ? `<div class="adv-more"><button class="btn-more" id="adv-more">اعرض المزيد (${num(left)} متبقية)</button></div>` : ''}` : ''}
`;

  box.hidden = false;
  wirePlates(box);

  const more = box.querySelector('#adv-more');
  if (more) more.onclick = () => { advShown = limit + ADV_STEP; renderAdvice(res); };

  const go = box.querySelector('[data-goto]');
  if (go) {
    go.onclick = () => {
      const rec = DATA.find(x => x.code === go.dataset.goto);
      const name = rec ? rec.name : '';
      document.getElementById('q').value = name;
      curQ = name; curCat = 'all'; curSrc = 'all'; curScope = 'all'; shown = 0;
      setScope('all');
      render();
      document.getElementById('grid').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
}

/* ------------------------------------------- الرجوع للحالة الأصلية ------ */
/*
   يُنادى تلقائيًا بمجرد أن يصبح مربع المستشار فارغًا — بلا أي زر.
   يمسح نتائج الترشيح، ويرجّع كل عناصر الصفحة لما كانت عليه قبل أي بحث.
   (اختيار «أحدث داتا / كل الداتا» يفضل زي ما هو.)
*/
function resetToInitial() {
  const box = document.getElementById('adv-out');
  if (box) { box.hidden = true; box.innerHTML = ''; }
  const note = document.getElementById('adv-mode-note');
  if (note) note.hidden = true;
  const modes = document.querySelector('.adv-mode');
  if (modes) modes.classList.remove('need');

  const q = document.getElementById('q');
  if (q) q.value = '';

  curQ = '';
  curCat = 'all';
  curSrc = 'all';
  curScope = 'all';
  shown = 0;
  hlQuery = '';
  clearTimeout(deb);

  setScope('all');

  render();
}

function initAdvisor() {
  const input = document.getElementById('adv-q');
  const btn = document.getElementById('adv-run');
  const box = document.getElementById('adv-out');
  const note = document.getElementById('adv-mode-note');
  const modes = document.querySelector('.adv-mode');
  const modeBtns = document.querySelectorAll('.mode-btn');

  const setMode = (m) => {
    advMode = m;
    modeBtns.forEach(b => b.setAttribute('aria-checked', b.dataset.mode === m ? 'true' : 'false'));
    modes.classList.remove('need');
    note.hidden = true;
  };

  const run = () => {
    const t = input.value.trim();
    if (!t) { resetToInitial(); return; }
    if (!advMode) {
      // الاختيار إجباري: مفيش ترشيحات قبل تحديد مصدر البيانات
      box.hidden = true; box.innerHTML = '';
      modes.classList.add('need');
      note.textContent = 'اختار الأول المستشار يبحث في «' + modeLabel('latest') + '» ولا «' + modeLabel('all') + '»، وبعدين اضغط «رشّح لي».';
      note.hidden = false;
      return;
    }
    advShown = 0;
    const res = ADVISOR.advise(t, DATA, { mode: advMode, sources: modeSources(advMode) });
    res.mode = advMode;
    renderAdvice(res);
    const out = document.getElementById('adv-results');
    if (out) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  modeBtns.forEach(b => {
    b.title = fxList(modeSources(b.dataset.mode)).join(' + ');
    // اختيار المصدر بس — التنفيذ بـ Enter أو زر «رشّح لي» فقط
    b.onclick = () => setMode(b.dataset.mode);
  });

  btn.onclick = run;

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); run(); }
  });

  const onEmpty = () => { if (!input.value.trim()) resetToInitial(); };
  input.addEventListener('input', onEmpty);
  input.addEventListener('search', onEmpty);
  input.addEventListener('cut', () => setTimeout(onEmpty, 0));
}

/* ------------------------------- شباك لينكات المواقع الرسمية وشباك مواقع AI */
/* كل زر بيفتح شباكه ويقفله، وشباك واحد بس بيبقى مفتوح. طول ما الشباك مفتوح الصفحة اللي وراه ثابتة، فلما
   يتقفل المكتبة بترجع زي ما كانت بالظبط. أي بحث أو ترشيح أو تصنيف جديد بيقفله عشان النتايج تبان. */
let linksBack = 0;
function showLinks(id) {                                 // id = الشباك المطلوب، وfalse = اقفل المفتوح
  const wins = Array.from(document.querySelectorAll('.links-win'));
  const now = wins.find(w => !w.hidden);
  if (id ? now && now.id === id : !now) return;          // هو أصلًا كده
  if (!now) {
    linksBack = window.scrollY;
    const gap = topOf(document.getElementById('top-dock')) - noteH();                        // الموبايل: اللوحة الجانبية بتبقى فوق البحث
    if (Math.abs(gap) > 1) window.scrollBy(0, gap * (window.pageZoom || 1));
  }
  wins.forEach(w => { w.hidden = w.id !== id; w.scrollTop = 0; });
  document.querySelectorAll('.links-btn').forEach(b => b.setAttribute('aria-expanded', b.getAttribute('aria-controls') === id));
  document.documentElement.classList.toggle('links-open', !!id);
  if (!id) window.scrollTo(0, linksBack);
}

/* --------------------------------------------------------------- التشغيل */
async function boot() {
  try {
    if (window.EMBEDDED_DATA) {          // نسخة الملف الواحد
      DATA = window.EMBEDDED_DATA;
      META = window.EMBEDDED_META;
    } else {                              // النسخة المقسّمة
      const [d, m] = await Promise.all([
        fetch(CONFIG.DATA_URL).then(r => r.json()),
        fetch(CONFIG.META_URL).then(r => r.json())
      ]);
      DATA = d; META = m;
    }
  } catch (e) {
    document.getElementById('grid').innerHTML =
      '<div class="empty"><div class="big">!</div>'
      + '<p>تعذّر تحميل ملفات البيانات.</p>'
      + '<p style="font-size:12px;margin-top:8px">لو بتفتح الملف بدبل كليك، استخدم نسخة '
      + '«مكتبة_البيانات_الجغرافية.html»، أو شغّل سيرفر محلي:<br>'
      + '<code style="direction:ltr;display:inline-block;margin-top:6px">python -m http.server 8000</code></p></div>';
    return;
  }

  prepare();
  initTheme();
  initSidebar();
  buildHeader();
  initAdvisor();

  /* البحث بالاسم: مفيش بحث مع الكتابة — التنفيذ بـ Enter أو زر «Enter» فقط */
  const q = document.getElementById('q');
  const runSearch = () => {
    curQ = q.value; shown = 0;
    clearTimeout(deb);
    render();
    const bar = document.querySelector('.results-bar');
    if (bar && curQ.trim()) bar.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); runSearch(); }
  });
  document.getElementById('q-go').onclick = runSearch;
  document.querySelectorAll('.links-btn').forEach(b => {
    b.onclick = () => showLinks(b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-controls'));
  });

  render();
  updateDockHeight();
  initDockMotion();
  window.addEventListener('resize', updateDockHeight);
  if (window.ResizeObserver) {
    const dockSize = new ResizeObserver(updateDockHeight);
    ['.top-dock', '.use-bar'].forEach(s => dockSize.observe(document.querySelector(s)));
    /* عرض البطاقات اتغيّر (الشاشة أو اللوحة): العناوين تتقاس من جديد */
    const refit = new ResizeObserver(list => list.forEach(e => { if (e.target.clientWidth !== e.target.fitWidth) fitTitles(e.target); }));
    refit.observe(document.getElementById('grid'));
    refit.observe(document.getElementById('adv-out'));
  }
}

document.addEventListener('DOMContentLoaded', boot);
