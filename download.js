/* ==========================================================================
   مكتبة البيانات الجغرافية — نظام التحميل (DOWNLOAD)
   --------------------------------------------------------------------------
   كل مجموعة بيانات متجهزة على الاستضافة كملف واحد كامل، فضغطة واحدة تكفي:

     • مجموعة من أكتر من ملف (شيب فايل بكل مكوناته .shp .shx .dbf .prj .cpg …،
       أو قاعدة .gdb كاملة، أو راستر بملفاته المرافقة .tfw .ovr .aux.xml)
         ← ملف ZIP واحد فيه كل الملفات بأسمائها الأصلية وبنفس تركيب الفولدرات.

     • مجموعة من ملف واحد (راستر .tif منفرد، KML، PDF، …)
         ← الملف نفسه.

   عند الضغط الصفحة بتنزّل الملف وتحفظه في مجلد التنزيلات (Downloads) باسمه العربي
   كما هو. لو سبنا الحفظ لرابط الاستضافة: الاسم العربي بيوصل متلخبط، وملفات النصوص
   (KML وLYRX وTXT …) بتتفتح في المتصفح بدل ما تتحمّل.
   الملفات الأكبر من DIRECT_OVER المتصفح نفسه بينزّلها من رابطها، فمفيش حد للحجم.

   «تحميل كل ملف لوحده» (في التفاصيل): بيقرا الملف المطلوب بس من جوه الـ ZIP
   من غير ما ينزّل الباقي.
   ========================================================================== */

'use strict';

(function () {

  /* ------------------------------------------------------- الروابط */
  function base() { return (window.CONFIG && CONFIG.DOWNLOAD_BASE) || ''; }

  /* رابط ملف التحميل الجاهز للمجموعة: مكان الحفظ + اسم ملف التحميل */
  function packageURL(rec) {
    return base() + (rec.path + '/' + rec.dl.name).split('/').map(encodeURIComponent).join('/');
  }

  function saveURL(rec) {
    const u = packageURL(rec);
    return /^https:\/\/huggingface\.co\//.test(u) ? u + '?download=true' : u;
  }

  function clickLink(href, filename) {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename || '';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 1000);
  }

  function problem(status) {
    if (status === 404) return 'الملف ده لسه مش موجود على الاستضافة.';
    if (status === 429) return 'فيه ضغط كبير على الاستضافة دلوقتي — استنى دقيقة وجرّب تاني.';
    if (status === 401 || status === 403) return 'الاستضافة رفضت الطلب (رمز ' + status + ') — جرّب تاني بعد شوية.';
    return 'الاستضافة مش بترد دلوقتي (رمز ' + status + ') — جرّب تاني بعد شوية.';
  }
  const OFFLINE = 'مفيش اتصال بالإنترنت — اتأكد من النت وجرّب تاني.';

  /* الملف موجود؟ الاستضافة بترد على الملف الموجود بتحويل (redirect) أو بمحتواه.
     null = المتصفح منع قراءة الرد، فبنكمّل التحميل من غير فحص. */
  async function exists(url) {
    const stop = new AbortController();
    try {
      const res = await fetch(url, { redirect: 'manual', signal: stop.signal, cache: 'no-store' });
      if (res.type === 'opaqueredirect' || res.ok) return true;
      throw Object.assign(new Error(problem(res.status)), { known: true });
    } catch (e) {
      if (e && e.known) throw e;
      if (navigator.onLine === false) throw new Error(OFFLINE);
      return null;
    } finally {
      stop.abort();
    }
  }

  /* ----------------------------------------- زر DOWNLOAD: المجموعة كاملة */
  const DIRECT_OVER = 200e6;                       // بايت

  /* بينزّل الملف جوه الصفحة ويحفظه باسمه. false = الملف كبير أو المتصفح منع القراءة، فبنسيبه للرابط */
  async function save(rec, ui) {
    const stop = new AbortController();
    let res;
    try {
      res = await fetch(packageURL(rec), { signal: stop.signal });
    } catch (e) {
      if (navigator.onLine === false) throw new Error(OFFLINE);
      return false;
    }
    if (!res.ok) throw new Error(problem(res.status));
    const total = +res.headers.get('content-length') || rec.dl.files.reduce((a, f) => a + f.s, 0);
    if (total > DIRECT_OVER || !res.body) { stop.abort(); return false; }
    const reader = res.body.getReader();
    const parts = [];
    let n = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value); n += value.length;
        if (ui && ui.progress) ui.progress(Math.min(1, n / total));
      }
    } catch (e) {
      throw new Error(navigator.onLine === false ? OFFLINE : 'الاتصال بالاستضافة اتقطع — جرّب تاني.');
    }
    if (rec.dl.mode !== 'zip' && n !== rec.dl.files[0].s) throw new Error('الملف وصل ناقص — جرّب تاني.');
    const href = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' }));
    clickLink(href, rec.dl.name);
    setTimeout(() => URL.revokeObjectURL(href), 120000);
    return true;
  }

  async function start(rec, ui) {
    if (!base()) throw new Error('رابط الاستضافة مش مكتوب في config.js.');
    if (await save(rec, ui)) return rec.dl.mode;
    const seen = await exists(packageURL(rec));
    if (seen) clickLink(saveURL(rec), rec.dl.name);
    else {                                         // من غير فحص: إطار مخفي عشان الصفحة ما تتقلبش لو الرابط فيه مشكلة
      const f = document.createElement('iframe');
      f.hidden = true;
      f.src = saveURL(rec);
      document.body.appendChild(f);
      setTimeout(() => f.remove(), 120000);
    }
    return rec.dl.mode;
  }

  /* --------------------------------- ملف واحد من جوه الـ ZIP (من «التفاصيل») */
  async function range(url, spec, onBytes) {
    let res;
    try {
      res = await fetch(url, { headers: { Range: 'bytes=' + spec } });
    } catch (e) {
      throw new Error(navigator.onLine === false ? OFFLINE : 'الاتصال بالاستضافة اتقطع — جرّب تاني.');
    }
    if (res.status !== 206) throw new Error(res.ok ? 'الاستضافة مش بتدعم تحميل جزء من الملف.' : problem(res.status));
    if (!onBytes || !res.body) return new Uint8Array(await res.arrayBuffer());
    const reader = res.body.getReader();
    const chunks = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); n += value.length;
      onBytes(n);
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);

  /* فهرس الـ ZIP (آخر الملف): اسم كل ملف ومكانه وحجمه */
  async function readIndex(url) {
    let tail = await range(url, '-66000');
    let v = view(tail), end = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('تعذّرت قراءة محتويات ملف ZIP.');
    const count = v.getUint16(end + 10, true), size = v.getUint32(end + 12, true), offset = v.getUint32(end + 16, true);
    if (offset === 0xFFFFFFFF || count === 0xFFFF) throw new Error('ملف ZIP كبير جدًا — استخدم زر DOWNLOAD.');
    let cd = size <= end ? tail.subarray(end - size, end) : await range(url, offset + '-' + (offset + size - 1));
    v = view(cd);
    const items = new Map();
    const text = new TextDecoder('utf-8');
    for (let i = 0, p = 0; i < count; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('تعذّرت قراءة محتويات ملف ZIP.');
      const n = v.getUint16(p + 28, true), x = v.getUint16(p + 30, true), c = v.getUint16(p + 32, true);
      items.set(text.decode(cd.subarray(p + 46, p + 46 + n)), {
        method: v.getUint16(p + 10, true), packed: v.getUint32(p + 20, true),
        size: v.getUint32(p + 24, true), offset: v.getUint32(p + 42, true), nameLen: n
      });
      p += 46 + n + x + c;
    }
    return items;
  }

  const INDEX = new Map();
  async function part(rec, name, ui) {
    const url = packageURL(rec);
    if (typeof DecompressionStream === 'undefined') throw new Error('متصفحك قديم ومش بيدعم تحميل ملف لوحده — استخدم زر DOWNLOAD.');
    if (!INDEX.has(url)) INDEX.set(url, await readIndex(url));
    const it = INDEX.get(url).get(name);
    if (!it) throw new Error('الملف مش موجود جوه ملف التحميل — استخدم زر DOWNLOAD.');
    const got = await range(url, it.offset + '-' + (it.offset + 30 + it.nameLen + 256 + it.packed),
      n => ui && ui.progress && ui.progress(Math.min(1, n / (it.packed + 1)), name));
    const v = view(got);
    if (v.getUint32(0, true) !== 0x04034b50) throw new Error('تعذّرت قراءة الملف من جوه الـ ZIP.');
    const at = 30 + v.getUint16(26, true) + v.getUint16(28, true);
    let blob = new Blob([got.subarray(at, at + it.packed)]);
    if (it.method === 8) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    if (blob.size !== it.size) throw new Error('الملف وصل ناقص — جرّب تاني.');
    const href = URL.createObjectURL(blob);
    clickLink(href, name.split('/').pop());
    setTimeout(() => URL.revokeObjectURL(href), 120000);
  }

  window.DL = { start, part, packageURL, saveURL };
})();
