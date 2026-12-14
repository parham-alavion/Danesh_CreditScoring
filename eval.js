'use strict';
/* ارزیابی: موضوعات ارزیابی، مدل‌های ارزیابی و سوابق ارزیابی.
   - موضوع: نوع موجودیت (شخص / شرکت / پروژه)، وضعیت، بازه‌ی زمانی و مدل‌های متصل.
   - مدل: اقلام ورودی از فرم‌های گردآوری اطلاعات، روش اجرا (فرمول عددی / فراخوانی LLM) و خروجی‌ها.
   - سوابق: هر «اجرای ارزیابی» یک موضوع را برای همه‌ی موجودیت‌های آن نوع محاسبه و رتبه‌بندی می‌کند. */

const E_TARGET = { people: 'شخص', proposals: 'پروژه', teams: 'شرکت' };
const E_TARGET_DESC = { people: 'فرم‌ها و اطلاعات مربوط به افراد', proposals: 'فرم‌ها و شاخص‌های مربوط به پروژه‌ها (پروپوزال‌ها)', teams: 'فرم‌ها و داده‌های مربوط به شرکت‌ها' };
const TOPIC_STATUS = { draft: 'پیش‌نویس', published: 'منتشرشده', closed: 'پایان‌یافته' };
const TOPIC_CLS = { draft: 'p-warn', published: 'p-ok', closed: '' };
const MODEL_STATUS = { draft: 'پیش‌نویس', configured: 'پیکربندی‌شده' };
const MODEL_CLS = { draft: 'p-warn', configured: 'p-ok' };
const METHOD = { formula: 'فرمول عددی', llm: 'فراخوانی LLM' };
const FTYPE_LABEL = { number: 'عدد', string: 'متن کوتاه', select: 'فهرست انتخابی' };
const TOKEN_RE = /\{\{\s*([^}]+?)\s*\}\}/g;
const FN = { round: Math.round, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt, pow: Math.pow, log: Math.log };
const r2 = n => Number(Number(n).toFixed(2));
let E = null;

/* ---------- helpers ---------- */
function ensureFieldNos() {                       // stable code of every library field: {{F-12}}
  let m = 0, ch = false;
  db.fields.forEach(f => { if (f.no) m = Math.max(m, f.no); });
  db.fields.forEach(f => { if (!f.no) { f.no = ++m; ch = true; } });
  return ch;
}
const tokOf = f => { if (!f.no) ensureFieldNos(); return 'F-' + f.no; };
function nextCode(prefix, coll, start) {
  let m = start;
  db[coll].forEach(r => { const x = new RegExp('^' + prefix + '-(\\d+)$').exec(r.code || ''); if (x) m = Math.max(m, +x[1]); });
  return prefix + '-' + (m + 1);
}
const entityName = (target, r) => target === 'people' ? pName(r) : (r.name || '—');
const targetBadge = t => badge(E_TARGET[t] || '—', t === 'teams' ? '' : t === 'proposals' ? 'p-dark' : 'p-blue');
const latestRun = topicId => db.runs.filter(r => r.topicId === topicId).sort((a, b) => b.at.localeCompare(a.at))[0];
const modelsOf = t => (t.modelIds || []).map(id => get('models', id)).filter(Boolean);
function baseKeyFor(coll, f) {
  const m = BASE_ALIAS[coll] || {};
  const k = Object.keys(m).find(x => normTxt(x) === normTxt(f.name));
  return k ? m[k] : null;
}
/* value of a library field for one record: base field, own value, or (multi-row forms) the average / joined rows */
function fieldValue(coll, rec, f) {
  const bk = baseKeyFor(coll, f);
  if (bk) { const v = bk === 'name' ? pName(rec) : rec[bk]; return Array.isArray(v) ? v.join('، ') : v; }
  const own = (rec.fieldData || {})[f.id];
  if (own != null && String(own).trim() !== '') return own;
  const vals = [];
  db.forms.filter(fm => fm.repeat && fm.fieldIds.includes(f.id)).forEach(fm => ((rec.formRows || {})[fm.id] || []).forEach(r => { if (r[f.id] != null && String(r[f.id]).trim() !== '') vals.push(r[f.id]); }));
  if (!vals.length) return null;
  const nums = vals.map(v => Number(normDigits(String(v))));
  return nums.every(n => !isNaN(n)) ? nums.reduce((a, b) => a + b, 0) / nums.length : vals.join('، ');
}
function safeEval(expr) {
  const rest = expr.replace(/\b(round|floor|ceil|min|max|abs|sqrt|pow|log)\b/g, '');
  if (!/^[\d+\-*/%().,\s<>=!?:&|]*$/.test(rest)) throw new Error('عبارت شامل نام یا نویسه‌ی غیرمجاز است.');
  const v = Function(...Object.keys(FN), `"use strict"; return (${expr});`)(...Object.values(FN));
  if (typeof v !== 'number' || !isFinite(v)) throw new Error('نتیجه‌ی فرمول عدد معتبر نیست.');
  return v;
}
/* compute one model for one record -> {score, outputs} | {missing} | {error} | {skipped} */
function runModel(model, coll, rec) {
  if (model.method !== 'formula') return { skipped: true, error: 'اجرای مدل‌های «فراخوانی LLM» نیازمند اتصال سرویس هوش مصنوعی است.' };
  const byTok = {}; (model.inputs || []).forEach(id => { const f = libField(id); if (f) byTok[tokOf(f)] = f; });
  const outs = {}, missing = new Set(), keys = (model.outputs || []).map(o => o.key);
  for (const o of model.outputs || []) {
    let bad = null;
    const expr = normDigits(o.formula || '').replace(TOKEN_RE, (m, t) => {
      if (byTok[t]) {
        const raw = fieldValue(coll, rec, byTok[t]);
        if (raw == null || String(raw).trim() === '') { missing.add(byTok[t].name); bad = bad || true; return '0'; }
        const n = Number(normDigits(String(raw)).replace(/[,٬]/g, ''));
        if (isNaN(n)) { bad = `مقدار «${raw}» برای «${byTok[t].name}» عدد نیست`; return '0'; }
        return `(${n})`;
      }
      if (t in outs) return `(${outs[t]})`;
      if (keys.includes(t)) { bad = bad || true; return '0'; }
      bad = `شناسه‌ی «${t}» تعریف نشده است`; return '0';
    });
    if (typeof bad === 'string') return { error: bad, missing: [...missing] };
    if (bad) continue;
    try { outs[o.key] = safeEval(expr); } catch (e) { return { error: `خروجی «${o.name}»: ${e.message}` }; }
  }
  if (missing.size) return { missing: [...missing] };
  const first = (model.outputs || [])[0];
  return first && first.key in outs ? { score: outs[first.key], outputs: outs } : { error: 'مدل خروجی ندارد.' };
}
function runTopic(topic) {
  const coll = topic.target, models = modelsOf(topic);
  const results = db[coll].map(rec => {
    const scores = {}, pct = [];
    let ok = true;
    models.forEach(m => {
      const r = runModel(m, coll, rec); scores[m.id] = r;
      if (r.skipped) return;
      if (r.error || (r.missing || []).length || r.score == null) { ok = false; return; }
      pct.push(r.score / (m.scale || 100) * 100);
    });
    const evaluable = models.filter(m => m.method === 'formula').length;
    return { entityId: rec.id, name: entityName(coll, rec), scores, complete: ok && evaluable > 0 && pct.length === evaluable, final: pct.length ? pct.reduce((a, b) => a + b, 0) / pct.length : null };
  });
  const run = { id: uid(), code: nextCode('RUN', 'runs', 0), topicId: topic.id, topicName: topic.name, target: coll, at: new Date().toISOString(),
    models: models.map(m => ({ id: m.id, name: m.name, scale: m.scale || 100, method: m.method })), results };
  db.runs.push(run); save();
  return run;
}

/* ---------- list configs ---------- */
CFG.topics = {
  title: 'موضوعات ارزیابی', sub: 'نوع موجودیت، بازه‌ی زمانی و مدل‌های لازم برای هر ارزیابی را یک‌جا مدیریت کنید.',
  coll: 'topics', single: 'موضوع', canAdd: 1, sub1: t => t.code, open: rec => openTopic(rec),
  rows: () => db.topics,
  cols: [
    ['عنوان موضوع', t => esc(t.name)],
    ['نوع موجودیت', t => targetBadge(t.target), t => E_TARGET[t.target] || ''],
    ['وضعیت', t => badge(TOPIC_STATUS[t.status] || '—', TOPIC_CLS[t.status]), t => TOPIC_STATUS[t.status] || ''],
    ['بازه زمانی', t => period(t), t => t.startDate || t.endDate || ''],
    ['مدل‌ها', t => `${nf((t.modelIds || []).length)} مدل`, t => (t.modelIds || []).length],
  ],
  search: t => [t.name, t.code, E_TARGET[t.target], TOPIC_STATUS[t.status]],
};
CFG.models = {
  title: 'مدل‌های ارزیابی', sub: 'مدل‌های سنجش توان تیم، تخصص اعضا، بلوغ فناوری و تجاری‌سازی را تعریف و مرور کنید.',
  coll: 'models', single: 'مدل', canAdd: 1, sub1: m => m.desc, open: rec => openModel(rec),
  rows: () => db.models,
  cols: [
    ['عنوان مدل', m => esc(m.name)],
    ['نوع موجودیت', m => targetBadge(m.target), m => E_TARGET[m.target] || ''],
    ['روش اجرا', m => esc(METHOD[m.method] || '—')],
    ['ورودی‌ها', m => `${nf((m.inputs || []).length)} قلم`, m => (m.inputs || []).length],
    ['خروجی', m => esc((m.outputs || [])[0]?.name || '—')],
    ['وضعیت', m => badge(MODEL_STATUS[m.status] || '—', MODEL_CLS[m.status]), m => MODEL_STATUS[m.status] || ''],
    ['آخرین تغییر', m => fdate(m.updatedAt), m => m.updatedAt || ''],
  ],
  search: m => [m.name, m.desc, m.code, E_TARGET[m.target], METHOD[m.method]],
};
CFG.runs = {
  title: 'سوابق ارزیابی', sub: 'هر اجرای ارزیابی با نتیجه‌ی نهایی و رتبه‌بندی ارزیابی‌شونده‌ها ثبت می‌شود. اجرا از صفحه‌ی «موضوع ارزیابی» انجام می‌شود.',
  coll: 'runs', single: 'ارزیابی', canAdd: 0, sub1: r => r.topicName, open: rec => openRun(rec),
  rows: () => db.runs,
  cols: [
    ['شناسه اجرا', r => `<span dir="ltr" class="codechip">${esc(r.code)}</span>`, r => r.code],
    ['موضوع ارزیابی', r => esc(r.topicName || '—')],
    ['نوع موجودیت', r => targetBadge(r.target), r => E_TARGET[r.target] || ''],
    ['ارزیابی‌شونده‌ها', r => `${nf(r.results.length)} مورد`, r => r.results.length],
    ['وضعیت', r => { const c = r.results.filter(x => x.complete).length; return `${badge(nf(c) + ' کامل', 'p-ok')} ${r.results.length - c ? badge(nf(r.results.length - c) + ' ناقص', 'p-warn') : ''}`; }, r => r.results.filter(x => x.complete).length],
    ['تاریخ اجرا', r => new Date(r.at).toLocaleString('fa-IR'), r => r.at],
  ],
  search: r => [r.code, r.topicName, E_TARGET[r.target]],
};

/* ---------- dialog plumbing ---------- */
function showE() { renderE(); if (!$('#edlg').open) $('#edlg').showModal(); }
function renderE() {
  ({ 'topic-view': renderTopicView, 'topic-edit': renderTopicEdit, 'model-view': renderModelView, 'model-edit': renderModelEdit, 'run-view': renderRunView })[E.mode]();
}
const eSel = (id, opts, val, extra = '') => `<select id="${id}"${extra}>${opts.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

/* ===================== topics ===================== */
function openTopic(rec) {
  E = rec ? { mode: 'topic-view', rec } : { mode: 'topic-edit', rec: null, draft: { name: '', target: '', status: 'draft', startDate: '', endDate: '', modelIds: [] } };
  showE();
}
function rankingHTML(run) {
  const done = run.results.filter(r => r.complete).sort((a, b) => b.final - a.final), part = run.results.filter(r => !r.complete);
  const cell = (r, m) => { const s = r.scores[m.id]; return s && s.score != null && !s.error && !(s.missing || []).length ? `${nf(r2(s.score))} از ${nf(m.scale)}` : s?.skipped ? '<span class="mut">نیازمند LLM</span>' : '<span class="mut">—</span>'; };
  const why = r => Object.entries(r.scores).map(([id, s]) => { const m = run.models.find(x => x.id === id); return s.skipped ? '' : s.error ? `${m?.name}: ${s.error}` : (s.missing || []).length ? `${m?.name}: فاقد ${s.missing.join('، ')}` : ''; }).filter(Boolean).join(' | ');
  return `<div class="xprev"><table><thead><tr><th>رتبه</th><th>ارزیابی‌شونده</th>${run.models.map(m => `<th>${esc(m.name)}</th>`).join('')}<th>نتیجه نهایی</th></tr></thead><tbody>
    ${done.length ? done.map((r, i) => `<tr><td>${nf(i + 1)}</td><td>${esc(r.name)}</td>${run.models.map(m => `<td>${cell(r, m)}</td>`).join('')}<td><b>${nf(r2(r.final))} از ۱۰۰</b></td></tr>`).join('') : `<tr><td colspan="${run.models.length + 3}" class="mut">هیچ موردی به‌طور کامل ارزیابی نشد.</td></tr>`}</tbody></table></div>
    ${part.length ? `<div class="sec" style="border:0;padding-top:12px;margin:0">ارزیابی ناقص (${nf(part.length)} مورد)</div><div class="xprev"><table><thead><tr><th>ارزیابی‌شونده</th><th>علت</th></tr></thead><tbody>${part.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(why(r) || 'اطلاعات ناقص است.')}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}
function renderTopicView() {
  const t = E.rec, models = modelsOf(t), used = new Set();
  models.forEach(m => (m.inputs || []).forEach(id => used.add(id)));
  const forms = db.forms.filter(f => formFor(f, t.target) && f.fieldIds.some(id => used.has(id)));
  const run = latestRun(t.id);
  $('#ebody').innerHTML = `
    <h2>جزئیات موضوع ارزیابی</h2>
    <div class="note"><b>${esc(t.name)}</b> <span dir="ltr" class="codechip">${esc(t.code)}</span><br>
      ${targetBadge(t.target)} ${badge(TOPIC_STATUS[t.status] || '—', TOPIC_CLS[t.status])} <span class="mut">بازه‌ی زمانی:</span> ${period(t)} · ${nf((t.modelIds || []).length)} مدل · ${nf(forms.length)} فرم</div>
    <div class="sec">مدل‌های متصل</div>
    ${models.length ? models.map(m => `<div class="frow"><div class="grow"><div class="nm">${esc(m.name)}</div><div class="rt">${esc(m.desc || '')}</div></div>${badge(METHOD[m.method], '')}${badge(MODEL_STATUS[m.status], MODEL_CLS[m.status])}</div>`).join('') : '<div class="mut">مدلی متصل نشده است.</div>'}
    <div class="sec">فرم‌ها و مشخصه‌های دریافتی</div>
    ${forms.length ? forms.map(f => `<div class="frow" style="display:block"><div class="nm">${esc(f.name)} <span class="mut">(${nf(f.fieldIds.length)} مشخصه)</span></div><div style="margin-top:6px">${formFields(f).map(x => `<span class="pill ${used.has(x.id) ? 'p-blue' : ''}" style="margin:2px">${esc(x.name)} · ${used.has(x.id) ? 'ورودی مدل' : 'فقط گردآوری'}</span>`).join('')}</div></div>`).join('') : '<div class="mut">فرمی برای این موضوع لازم نیست.</div>'}
    <div class="sec">نتایج و رتبه‌بندی</div>
    ${run ? `<p class="hint">آخرین اجرا: ${new Date(run.at).toLocaleString('fa-IR')} (${esc(run.code)}). نتیجه‌ی نهایی میانگین ساده‌ی امتیاز مدل‌های متصل (برحسب درصد) است و رتبه از بیشترین میانگین تعیین می‌شود.</p>${rankingHTML(run)}` : '<div class="mut">هنوز ارزیابی اجرا نشده است.</div>'}
    <div class="err" id="e-err"></div>
    <div class="actions"><button type="button" class="ghost danger" data-e="tdel">حذف موضوع</button><span class="sp"></span>
      <button type="button" class="ghost" data-e="close">بستن</button>
      <button type="button" class="ghost" data-e="tedit">ویرایش موضوع</button>
      <button type="button" class="dark" data-e="trun">اجرای ارزیابی</button></div>`;
}
function renderTopicEdit() {
  const d = E.draft, avail = db.models.filter(m => m.target === d.target);
  $('#ebody').innerHTML = `
    <h2>${E.rec ? 'ویرایش موضوع ارزیابی' : 'ایجاد موضوع ارزیابی'}</h2>
    <div class="grid">
      <div class="f wide"><label class="l req">عنوان موضوع</label><input id="e-name" value="${esc(d.name)}"></div>
      <div class="f"><label class="l req">نوع موجودیت</label>${eSel('e-target', [['', '— انتخاب کنید —'], ...toOpts(E_TARGET)], d.target)}</div>
      <div class="f"><label class="l req">وضعیت</label>${eSel('e-status', toOpts(TOPIC_STATUS), d.status)}</div>
      <div class="f"><label class="l">تاریخ شروع</label><input id="e-start" type="date" value="${esc(d.startDate)}"></div>
      <div class="f"><label class="l">تاریخ پایان</label><input id="e-end" type="date" value="${esc(d.endDate)}"></div>
      <div class="sec">مدل‌های ارزیابی</div>
      <div class="f wide">${!d.target ? '<div class="mut">ابتدا نوع موجودیت را انتخاب کنید.</div>'
        : avail.length ? `<div class="checks">${avail.map(m => `<label><input type="checkbox" data-e="tmodel" value="${m.id}"${d.modelIds.includes(m.id) ? ' checked' : ''}>${esc(m.name)} ${m.status === 'draft' ? '<span class="mut">(پیش‌نویس)</span>' : ''}</label>`).join('')}</div>`
        : '<div class="mut">مدلی برای این نوع موجودیت تعریف نشده است؛ از بخش «مدل‌های ارزیابی» بسازید.</div>'}</div>
    </div>
    <div class="err" id="e-err"></div>
    <div class="actions"><span class="sp"></span><button type="button" class="ghost" data-e="${E.rec ? 'tcancel' : 'close'}">انصراف</button><button type="button" class="dark" data-e="tsave">ذخیره</button></div>`;
}

/* ===================== models ===================== */
function openModel(rec) {
  E = rec ? { mode: 'model-view', rec } : { mode: 'model-edit', rec: null, step: 1, formSel: '', draft: { name: '', desc: '', target: '', method: 'formula', inputs: [], outputs: [{ key: 'score', name: '', formula: '' }], prompt: '', scale: 100 } };
  showE();
}
function modelForms(m) {
  const used = new Set(m.inputs || []);
  return db.forms.filter(f => formFor(f, m.target) && f.fieldIds.some(id => used.has(id)));
}
function renderModelView() {
  const m = E.rec, used = new Set(m.inputs || []), forms = modelForms(m);
  $('#ebody').innerHTML = `
    <h2>جزئیات ${esc(m.name)}</h2>
    <div class="note">${badge(MODEL_STATUS[m.status] || '—', MODEL_CLS[m.status])} ${targetBadge(m.target)} ${badge(METHOD[m.method] || '—', '')}<br>${esc(m.desc || '')}<br>
      <span class="mut">موجودیت هدف: ${E_TARGET[m.target]} · روش اجرا: ${METHOD[m.method]} · ${nf(forms.length)} فرم | ${nf(used.size)} قلم</span></div>
    <div class="sec">${m.method === 'formula' ? 'فرمول و رابطه‌ی محاسباتی' : 'خروجی مدل LLM'}</div>
    ${m.method === 'llm' ? `<div class="note" style="white-space:pre-wrap">${esc(m.prompt || '')}</div>` : ''}
    ${(m.outputs || []).map((o, i) => `<div class="frow" style="display:block"><div class="nm">${esc(o.name)}</div>${m.method === 'formula' ? `<code dir="ltr" style="display:block;margin-top:6px">= ${esc(o.formula || '')}</code>` : `<div class="rt">${esc(o.formula || '')}</div>`}</div>`).join('') || '<div class="mut">خروجی تعریف نشده است.</div>'}
    <div class="sec">راهنمای شناسه‌ی ورودی‌ها</div>
    ${[...used].map(libField).filter(Boolean).map(f => `<div class="frow"><div class="grow">${esc(f.name)}</div><span dir="ltr" class="codechip">{{${tokOf(f)}}}</span></div>`).join('') || '<div class="mut">ورودی انتخاب نشده است.</div>'}
    <div class="sec">فرم‌ها و ورودی‌های مصرفی</div>
    ${forms.map(f => `<div class="frow" style="display:block"><div class="nm">${esc(f.name)}</div><div class="rt">مصرف مدل: ${formFields(f).filter(x => used.has(x.id)).map(x => esc(x.name)).join('، ')}</div></div>`).join('') || '<div class="mut">—</div>'}
    <div class="actions"><button type="button" class="ghost danger" data-e="mdel">حذف مدل</button><span class="sp"></span><button type="button" class="ghost" data-e="close">بستن</button><button type="button" class="dark" data-e="medit">ویرایش مدل</button></div>`;
}
const M_STEPS = ['مشخصات و موجودیت', 'ورودی‌های مدل', 'روش اجرا', 'خروجی‌ها'];
function renderModelEdit() {
  const d = E.draft, s = E.step;
  let body = '';
  if (s === 1) {
    body = `<h3>مدل چه چیزی را ارزیابی می‌کند؟</h3><p class="hint">نوع موجودیت تعیین می‌کند کدام فرم‌ها و اقلام در دسترس باشند.</p>
      <div class="cards">${toOpts(E_TARGET).map(([v, l]) => `<button type="button" class="card3${d.target === v ? ' on' : ''}" data-e="mtarget" data-v="${v}"><b>${l}</b><span>${E_TARGET_DESC[v]}</span></button>`).join('')}</div>
      <div class="grid"><div class="f wide"><label class="l req">عنوان مدل</label><input id="m-name" value="${esc(d.name)}" placeholder="مثلاً توانمندی تیم یا اثرگذاری علمی"></div>
      <div class="f wide"><label class="l">توضیح کوتاه</label><input id="m-desc" value="${esc(d.desc)}" placeholder="هدف و کاربرد این مدل را توضیح دهید"></div></div>`;
  } else if (s === 2) {
    const forms = db.forms.filter(f => formFor(f, d.target)), sel = new Set(d.inputs);
    const active = f => f.fieldIds.some(id => sel.has(id)), cur = forms.find(f => f.id === E.formSel) || forms[0];
    const nForms = forms.filter(active).length;
    body = `<h3>اقلام مصرفی مدل را انتخاب کنید</h3><p class="hint">ابتدا یک فرم را انتخاب کنید، سپس اقلام موردنیاز مدل را از پنل همان فرم علامت بزنید. انتخاب یک قلم، کل فرم را برای دریافت اطلاعات فعال می‌کند؛ اما فقط اقلام انتخاب‌شده در محاسبه مصرف می‌شوند.</p>
      <div class="note">${nf(nForms)} فرم فعال | ${nf(sel.size)} قلم منتخب</div>
      ${forms.length ? `<div class="cols2"><div><b>۱. انتخاب فرم</b>${forms.map(f => `<button type="button" class="frow" style="width:100%;text-align:start;${cur && cur.id === f.id ? 'border-color:var(--blue);background:var(--soft)' : ''}" data-e="mform" data-id="${f.id}"><span class="grow nm">${esc(f.name)}</span>${active(f) ? badge('فعال', 'p-ok') : ''}<span class="mut">${nf(f.fieldIds.length)} قلم</span></button>`).join('')}</div>
        <div><b>۲. انتخاب اقلام فرم</b>${cur ? formFields(cur).map(f => `<label class="frow" style="cursor:pointer"><input type="checkbox" style="width:auto" data-e="mfield" value="${f.id}"${sel.has(f.id) ? ' checked' : ''}><span class="grow nm">${esc(f.name)}</span>${badge(FTYPE_LABEL[f.type], '')}</label>`).join('') : ''}</div></div>`
      : '<div class="mut">فرمی برای این نوع موجودیت تعریف نشده است؛ ابتدا در «فرم‌های دریافت اطلاعات» فرم بسازید.</div>'}`;
  } else if (s === 3) {
    body = `<h3>مدل چگونه اجرا شود؟</h3>
      <div class="cards">${toOpts(METHOD).map(([v, l]) => `<button type="button" class="card3${d.method === v ? ' on' : ''}" data-e="mmethod" data-v="${v}"><b>${l}</b><span>${v === 'formula' ? 'محاسبه‌ی خروجی‌ها با رابطه‌ی عددی روی اقلام ورودی' : 'ارسال اقلام ورودی به مدل زبانی با دستورالعمل (نیازمند اتصال سرویس)'}</span></button>`).join('')}</div>
      ${d.method === 'llm' ? `<div class="f"><label class="l req">دستورالعمل (پرامپت)</label><textarea id="m-prompt" rows="6" placeholder="با شناسه‌ی اقلام مثل {{F-3}} به ورودی‌ها اشاره کنید">${esc(d.prompt)}</textarea></div>` : '<p class="hint">در مرحله‌ی بعد برای هر خروجی یک فرمول می‌نویسید.</p>'}`;
  } else {
    const toks = d.inputs.map(libField).filter(Boolean), o = d.outputs[0];
    body = `<h3>خروجی${d.method === 'formula' ? ' و فرمول' : ''}</h3>
      <p class="hint">هر مدل یک خروجی دارد؛ همین خروجی امتیاز مدل است و در رتبه‌بندی استفاده می‌شود.${d.method === 'formula' ? ' فرمول می‌تواند از توابع round، floor، ceil، min، max، abs، sqrt و pow استفاده کند.' : ''}</p>
      <div class="grid"><div class="f wide"><label class="l req">نام خروجی</label><input data-o="0" data-k="name" value="${esc(o.name)}" placeholder="مثلاً امتیاز توانمندی تیم"></div>
+

      <div class="f wide"><label class="l${d.method === 'formula' ? ' req' : ''}">${d.method === 'formula' ? 'فرمول' : 'توضیح خروجی'}</label><textarea data-o="0" data-k="formula" rows="3" dir="${d.method === 'formula' ? 'ltr' : 'rtl'}">${esc(o.formula)}</textarea></div></div>
      ${d.method === 'formula' ? `<div class="sec">راهنمای شناسه‌ی ورودی‌ها <span class="hint">(برای درج در فرمول، روی شناسه کلیک کنید)</span></div>
      <div>${toks.map(f => `<button type="button" class="mini" data-e="otok" data-t="${tokOf(f)}" title="${esc(f.name)}">${esc(f.name)} <span dir="ltr">{{${tokOf(f)}}}</span></button>`).join('') || '<span class="mut">ورودی انتخاب نشده است.</span>'}</div>` : ''}`;
  }
  $('#ebody').innerHTML = `
    <h2>${E.rec ? 'ویرایش مدل ارزیابی' : 'ایجاد مدل ارزیابی'}</h2>
    <div class="steps">${M_STEPS.map((l, i) => `<button type="button" class="${i + 1 === s ? 'on' : ''}" data-e="mstep" data-n="${i + 1}">${nf(i + 1)}. ${l}</button>`).join('')}</div>
    ${body}
    <div class="err" id="e-err"></div>
    <div class="actions"><span class="hint">مرحله ${nf(s)} از ۴</span><span class="sp"></span>
      <button type="button" class="ghost" data-e="${E.rec ? 'mcancel' : 'close'}">انصراف</button>
      ${s > 1 ? '<button type="button" class="ghost" data-e="mprev">مرحله قبل</button>' : ''}
      ${s < 4 ? '<button type="button" class="ghost" data-e="mnext">مرحله بعد</button>' : ''}
      <button type="button" class="ghost" data-e="msave" data-draft="1">ذخیره پیش‌نویس</button>
      ${s === 4 ? '<button type="button" class="dark" data-e="msave">ذخیره مدل</button>' : ''}</div>`;
}
/* returns an error text, or '' when the draft is a complete, working model */
function checkModel(d, full) {
  if (!d.name.trim()) return 'عنوان مدل الزامی است.';
  if (!d.target) return 'نوع موجودیت را انتخاب کنید.';
  if (!full) return '';
  if (!d.inputs.length) return 'حداقل یک قلم ورودی انتخاب کنید.';
  if (d.method === 'llm' && !d.prompt.trim()) return 'دستورالعمل مدل LLM را بنویسید.';
  const o = d.outputs[0], known = new Set(d.inputs.map(libField).filter(Boolean).map(tokOf));
  if (!o.name.trim()) return 'نام خروجی الزامی است.';
  if (d.method === 'formula') {
    if (!o.formula.trim()) return 'فرمول الزامی است.';
    let bad = '';
    const expr = normDigits(o.formula).replace(TOKEN_RE, (m, t) => { if (known.has(t)) return '(1)'; bad = `«${t}» ورودی این مدل نیست.`; return '0'; });
    if (bad) return bad;
    try { safeEval(expr); } catch (e) { return e.message; }
  }  return '';
}

/* ===================== runs ===================== */
function openRun(rec) { E = { mode: 'run-view', rec }; showE(); }
function renderRunView() {
  const r = E.rec;
  $('#ebody').innerHTML = `
    <h2>نتیجه‌ی ارزیابی <span dir="ltr" class="codechip">${esc(r.code)}</span></h2>
    <div class="note"><b>${esc(r.topicName || '—')}</b><br>${targetBadge(r.target)} <span class="mut">اجرا شده در ${new Date(r.at).toLocaleString('fa-IR')} · ${nf(r.results.length)} ارزیابی‌شونده · مدل‌ها: ${r.models.map(m => esc(m.name)).join('، ')}</span></div>
    ${rankingHTML(r)}
    <div class="actions"><button type="button" class="ghost danger" data-e="rdel">حذف این سابقه</button><span class="sp"></span><button type="button" class="ghost" data-e="rexport">خروجی اکسل</button><button type="button" class="dark" data-e="close">بستن</button></div>`;
}
function exportRun(r) {
  const done = r.results.filter(x => x.complete).sort((a, b) => b.final - a.final), part = r.results.filter(x => !x.complete);
  const cellOf = (x, m) => { const s = x.scores[m.id]; return s && s.score != null && !s.error && !(s.missing || []).length ? r2(s.score) : ''; };
  const head = ['رتبه', 'ارزیابی‌شونده', ...r.models.map(m => m.name), 'نتیجه نهایی (از ۱۰۰)', 'وضعیت'];
  const rows = [...done.map((x, i) => [i + 1, x.name, ...r.models.map(m => cellOf(x, m)), r2(x.final), 'کامل']), ...part.map(x => ['', x.name, ...r.models.map(m => cellOf(x, m)), '', 'ناقص'])];
  if (window.XLSX) { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...rows]), 'نتایج'); XLSX.writeFile(wb, `ارزیابی ${r.code}.xlsx`); }
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map(x => x.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv' })); a.download = `ارزیابی ${r.code}.csv`; a.click(); }
}

/* ===================== events ===================== */
$('#ebody').addEventListener('input', e => {
  const t = e.target;
  if (E?.mode === 'topic-edit') {
    const d = E.draft;
    if (t.id === 'e-name') d.name = t.value; else if (t.id === 'e-start') d.startDate = t.value; else if (t.id === 'e-end') d.endDate = t.value;
  } else if (E?.mode === 'model-edit') {
    const d = E.draft;
    if (t.id === 'm-name') d.name = t.value; else if (t.id === 'm-desc') d.desc = t.value; else if (t.id === 'm-prompt') d.prompt = t.value;
    else if (t.dataset.o != null) { d.outputs[+t.dataset.o][t.dataset.k] = t.value; E.lastFormula = t.dataset.k === 'formula' ? +t.dataset.o : E.lastFormula; }
  }
});
$('#ebody').addEventListener('focusin', e => { if (E?.mode === 'model-edit' && e.target.dataset?.k === 'formula') E.lastFormula = +e.target.dataset.o; });
$('#ebody').addEventListener('change', e => {
  const t = e.target;
  if (E?.mode === 'topic-edit') {
    const d = E.draft;
    if (t.id === 'e-target') { d.target = t.value; d.modelIds = []; renderTopicEdit(); }
    else if (t.id === 'e-status') d.status = t.value;
    else if (t.dataset.e === 'tmodel') d.modelIds = [...document.querySelectorAll('#ebody [data-e=tmodel]:checked')].map(x => x.value);
  } else if (E?.mode === 'model-edit' && t.dataset.e === 'mfield') {
    const d = E.draft; d.inputs = t.checked ? [...new Set([...d.inputs, t.value])] : d.inputs.filter(x => x !== t.value); renderModelEdit();
  }
});
$('#ebody').addEventListener('click', e => {
  const b = e.target.closest('[data-e]'); if (!b || b.disabled || b.tagName === 'INPUT') return;
  const a = b.dataset.e, err = m => { const x = $('#e-err'); if (x) x.textContent = m; };
  if (a === 'close') return $('#edlg').close();
  /* topics */
  if (a === 'tedit') { const t = E.rec; E = { mode: 'topic-edit', rec: t, draft: { name: t.name, target: t.target, status: t.status, startDate: t.startDate || '', endDate: t.endDate || '', modelIds: [...(t.modelIds || [])] } }; return renderE(); }
  if (a === 'tcancel') { E = { mode: 'topic-view', rec: E.rec }; return renderE(); }
  if (a === 'tsave') {
    const d = E.draft;
    if (!d.name.trim()) return err('عنوان موضوع الزامی است.');
    if (!d.target) return err('نوع موجودیت را انتخاب کنید.');
    if (d.startDate && d.endDate && d.endDate < d.startDate) return err('تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.');
    const rec = { ...(E.rec || { id: uid(), code: nextCode('TOP', 'topics', 100) }), name: d.name.trim(), target: d.target, status: d.status, startDate: d.startDate, endDate: d.endDate, modelIds: [...d.modelIds], updatedAt: today() };
    if (E.rec) db.topics[db.topics.findIndex(x => x.id === rec.id)] = rec; else db.topics.push(rec);
    if (!save()) return;
    render(); E = { mode: 'topic-view', rec }; renderE(); return toast('موضوع ذخیره شد.');
  }
  if (a === 'tdel') {
    if (!confirm('این موضوع حذف شود؟ سوابق اجراهای قبلی آن باقی می‌ماند.')) return;
    db.topics = db.topics.filter(x => x.id !== E.rec.id); save(); render(); return $('#edlg').close();
  }
  if (a === 'trun') {
    const t = E.rec, ms = modelsOf(t);
    if (!ms.length) return err('ابتدا حداقل یک مدل به این موضوع متصل کنید.');
    const draftM = ms.filter(m => m.status !== 'configured');
    if (draftM.length && !confirm(`مدل‌های «${draftM.map(m => m.name).join('، ')}» هنوز پیش‌نویس‌اند و ممکن است خطا بدهند. ادامه می‌دهید؟`)) return;
    if (!db[t.target].length) return err('هیچ موجودیتی از این نوع ثبت نشده است.');
    const run = runTopic(t); render(); renderE();
    const ok = run.results.filter(x => x.complete).length;
    return toast(`ارزیابی اجرا شد: ${nf(ok)} مورد کامل، ${nf(run.results.length - ok)} مورد ناقص. (${run.code})`);
  }
  /* models */
  if (a === 'medit') { const m = E.rec; E = { mode: 'model-edit', rec: m, step: 1, formSel: '', draft: { name: m.name, desc: m.desc || '', target: m.target, method: m.method, inputs: [...(m.inputs || [])], outputs: [{ key: 'score', name: '', formula: '', ...((m.outputs || [])[0] || {}) }], prompt: m.prompt || '', scale: m.scale || 100 } }; return renderE(); }
  if (a === 'mcancel') { E = { mode: 'model-view', rec: E.rec }; return renderE(); }
  if (a === 'mdel') {
    const used = db.topics.filter(t => (t.modelIds || []).includes(E.rec.id));
    if (used.length && !confirm(`این مدل به ${nf(used.length)} موضوع متصل است و از آن‌ها برداشته می‌شود. حذف شود؟`)) return;
    if (!used.length && !confirm('این مدل حذف شود؟')) return;
    db.topics.forEach(t => { t.modelIds = (t.modelIds || []).filter(x => x !== E.rec.id); });
    db.models = db.models.filter(x => x.id !== E.rec.id); save(); render(); return $('#edlg').close();
  }
  if (a === 'mstep') { E.step = +b.dataset.n; return renderE(); }
  if (a === 'mprev') { E.step--; return renderE(); }
  if (a === 'mnext') {
    const m = checkModel(E.draft, false); if (E.step === 1 && m) return err(m);
    if (E.step === 2 && !E.draft.inputs.length) return err('حداقل یک قلم انتخاب کنید.');
    E.step++; return renderE();
  }
  if (a === 'mtarget') { if (E.draft.target !== b.dataset.v) { E.draft.target = b.dataset.v; E.draft.inputs = []; E.formSel = ''; } return renderE(); }
  if (a === 'mform') { E.formSel = b.dataset.id; return renderE(); }
  if (a === 'mmethod') { E.draft.method = b.dataset.v; return renderE(); }
  if (a === 'otok') {
    const i = E.lastFormula ?? 0, ta = document.querySelector(`#ebody textarea[data-o="${i}"][data-k="formula"]`); if (!ta) return;
    const p = ta.selectionStart ?? ta.value.length, ins = `{{${b.dataset.t}}}`;
    ta.value = ta.value.slice(0, p) + ins + ta.value.slice(ta.selectionEnd ?? p); E.draft.outputs[i].formula = ta.value; ta.focus(); ta.selectionStart = ta.selectionEnd = p + ins.length; return;
  }
  if (a === 'msave') {
    const d = E.draft, draft = !!b.dataset.draft, m = checkModel(d, !draft);
    if (m) return err(m + (draft ? '' : ' (برای ذخیره‌ی ناقص از «ذخیره پیش‌نویس» استفاده کنید.)'));
    const rec = { ...(E.rec || { id: uid(), code: nextCode('MDL', 'models', 0) }), name: d.name.trim(), desc: d.desc.trim(), target: d.target, method: d.method, inputs: [...d.inputs],
      outputs: [{ key: 'score', name: d.outputs[0].name.trim(), formula: d.outputs[0].formula.trim() }], prompt: d.prompt, scale: 100,
      status: draft && checkModel(d, true) ? 'draft' : 'configured', updatedAt: today() };
    if (E.rec) db.models[db.models.findIndex(x => x.id === rec.id)] = rec; else db.models.push(rec);
    if (!save()) return;
    render(); E = { mode: 'model-view', rec }; renderE(); return toast(rec.status === 'configured' ? 'مدل ذخیره شد.' : 'مدل به‌صورت پیش‌نویس ذخیره شد.');
  }
  /* runs */
  if (a === 'rexport') return exportRun(E.rec);
  if (a === 'rdel') { if (!confirm('این سابقه حذف شود؟')) return; db.runs = db.runs.filter(x => x.id !== E.rec.id); save(); render(); return $('#edlg').close(); }
});

(db.models || []).forEach(m => { if ((m.outputs || []).length > 1) m.outputs = [m.outputs[0]]; });   // a model has exactly one output
