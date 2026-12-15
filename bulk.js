'use strict';
/* Bulk registration from a single-sheet Excel / CSV: every row is one record (person / company / proposal).
   Base tab  -> creates or updates records.   Form tab -> fills that form's fields of existing records.
   The link column is the record's id: «کد ملی» for people, «شناسه شرکت» for companies, «id» for proposals.
   Stages: upload -> preview (confirm) -> processing -> (error | ready) -> final registration. */

const ROWKEY = {
  people: { label: 'کد ملی', field: 'nationalCode', alias: ['کد ملی', 'کدملی'] },
  teams: { label: 'شناسه شرکت', field: 'code', alias: ['شناسه شرکت', 'کد شرکت', 'شناسه', 'id'], auto: true },   // blank on a new company: the id is generated
  proposals: { label: 'id', field: 'code', alias: ['id', 'شناسه', 'شناسه (id)'], auto: true },   // blank on a new proposal: the id is generated
};
let X = null, bulkDirty = false;
const isEmptyVal = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const cleanHdr = h => normTxt(h).replace(/\s*\*+$/, '').replace(/\s*\([^)]*\)\s*$/, '');   // «شماره همراه شرکت (رابط)» matches «شماره همراه شرکت»
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- what a tab collects ---------- */
function ctxFor(coll, scope, colIds) {
  const key = ROWKEY[coll];
  if (scope === 'base') {
    const specs = FIELDS[coll]({}).filter(f => f.k && f.k !== key.field && f.xl !== false);
    return { coll, key, form: null, title: 'اطلاعات پایه', cols: specs.map(f => ({ label: f.label, spec: f })) };
  }
  const form = get('forms', scope);
  return { coll, key, form, repeat: !!form?.repeat, title: form ? form.name : '', colIds, cols: (colIds || []).map(libField).filter(Boolean).map(f => ({ label: f.name, field: f })) };
}
function bulkContext() {
  const form = FT.view === 'extra' && FT.active ? get('forms', FT.active) : null;
  return ctxFor(editing.coll, form ? form.id : 'base', form ? ownedFields(form).map(f => f.id) : null);
}
function colGuide(c, coll) {
  if (c.spec) {
    const f = c.spec;
    const need = f.req ? (f.k === 'origin' && coll === 'proposals' ? 'الزامی (اگر RFP انتخاب نشده)' : 'الزامی') : 'اختیاری';
    let d = f.hint || f.xhint || '';
    if (f.type === 'select') d = 'یکی از: ' + f.opts().map(o => o[1]).join('، ');
    if (f.type === 'multidrop') d = 'یک یا چند مورد از: ' + f.opts().map(o => o[1]).join('، ') + ' (با «،» جدا شوند)';
    return [c.label, need, d];
  }
  return [c.label, c.field.required ? 'الزامی' : 'اختیاری', `${FTYPE[c.field.type]} — ${ruleText(c.field)}`];
}

/* ---------- template ---------- */
function downloadBulkTemplate(ctx0) {
  const ctx = ctx0 || bulkContext(), head = ['ردیف', ctx.key.label, ...ctx.cols.map(c => c.label)];
  const safe = (CFG[ctx.coll].single + ' - ' + ctx.title).replace(/[\\/:*?"<>|]/g, ' ');
  if (window.XLSX) {
    const wb = XLSX.utils.book_new(), add = (aoa, name) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
    add([head, [1, ...head.slice(1).map(() => '')]], 'اطلاعات');
    const kd = ctx.form ? 'الزامی؛ شناسه‌ی رکورد ثبت‌شده در سامانه' + (ctx.coll === 'teams' ? ' (از «خروجی اکسل» صفحه‌ی شرکت‌ها بگیرید).' : '.')
      : ctx.coll === 'teams' ? 'برای شرکت جدید خالی بگذارید (شناسه خودکار ساخته می‌شود)؛ برای به‌روزرسانی، شناسه‌ی شرکت را بنویسید.'
      : ctx.coll === 'people' ? 'کلید اتصال: کد ملی (۱۰ رقم). اگر وجود داشته باشد به‌روزرسانی می‌شود، وگرنه ثبت جدید.'
      : 'کلید اتصال: شناسه (ID). اگر وجود داشته باشد به‌روزرسانی می‌شود، وگرنه ثبت جدید.';
    const note = ctx.repeat ? [['', '', ''], ['فرم چندردیفی', '', 'برای هر شناسه می‌توانید چند سطر بنویسید (مثلاً هر عضو یک سطر). '+(ctx.form.rowKey ? 'ردیف‌هایی که «' + (libField(ctx.form.rowKey)?.name || '') + '» آن‌ها در سامانه برای همان رکورد هست به‌روز می‌شوند و بقیه اضافه می‌شوند.' : 'ردیف‌های فایل جایگزین ردیف‌های قبلی همین فرم برای آن رکورد می‌شود.')]] : [];
    add([['ستون', 'الزام', 'توضیح'], ['ردیف', 'اختیاری', 'شماره ردیف؛ فقط برای خوانایی'], [ctx.key.label, ctx.coll === 'teams' && !ctx.form ? 'اختیاری' : 'الزامی', kd], ...ctx.cols.map(c => colGuide(c, ctx.coll)), ...note], 'راهنما');
    XLSX.writeFile(wb, safe + '.xlsx');
  } else {
    const csv = '﻿' + head.map(h => '"' + String(h).replace(/"/g, '""') + '"').join(',') + '\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = safe + '.csv'; a.click();
  }
}

/* ---------- history table ---------- */
const UP_ST = { processing: ['در حال پردازش…', 'p-warn'], ready: ['آماده ثبت نهایی', 'p-blue'], done: ['ثبت‌شده', 'p-ok'], error: ['دارای خطا', 'p-bad'], cancelled: ['لغو شده', 'p-warn'] };
function historyHTML(ctx) {
  const scope = ctx.form ? ctx.form.id : 'base';
  const rows = (db.uploads || []).filter(u => u.coll === ctx.coll && u.scope === scope).sort((a, b) => b.at.localeCompare(a.at));
  if (!rows.length) return '<div class="mut" style="margin-top:14px">هنوز فایلی بارگذاری نشده است.</div>';
  return `<div class="sec" style="border:0;padding-top:14px;margin:0">فایل‌های بارگذاری‌شده</div>
    <div class="xprev"><table><thead><tr><th>ردیف</th><th>فایل</th><th>وضعیت</th><th>تعداد سطر</th><th>نتیجه</th><th>تاریخ</th><th>جزئیات</th></tr></thead><tbody>
    ${rows.map((u, i) => `<tr><td class="mut">${nf(rows.length - i)}</td>
      <td>${u.data ? `<a href="${u.data}" download="${esc(u.fileName)}">${esc(u.fileName)}</a>` : esc(u.fileName)}</td>
      <td>${badge(UP_ST[u.status][0], UP_ST[u.status][1])}</td><td>${nf(u.rows)}</td>
      <td>${u.status === 'done' ? `${nf(u.created)} جدید · ${nf(u.updated)} به‌روزرسانی` : u.status === 'error' ? `${nf(u.errorCount)} خطا` : u.status === 'ready' ? 'بدون مشکل' : '—'}</td>
      <td>${new Date(u.at).toLocaleString('fa-IR')}</td>
      <td>${u.status === 'error' ? `<button type="button" class="mini" data-x="errs" data-id="${u.id}">جزئیات خطاها</button>`
        : u.status === 'ready' ? `<button type="button" class="mini" data-x="finalize" data-id="${u.id}"><b>ثبت نهایی</b></button><button type="button" class="mini" data-x="dropready" data-id="${u.id}">لغو</button>` : '—'}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- modal ---------- */
function openBulkModal() { renderBulk(); if (!$('#xdlg').open) $('#xdlg').showModal(); }
function openBulk() {
  const ctx = bulkContext();
  if (ctx.form && !ctx.cols.length) return toast('این فرم مشخصهٔ قابل تکمیلی ندارد (مشخصه‌های آن در جای دیگری درخواست شده‌اند).');
  X = { ctx, step: 'upload' }; openBulkModal();
}
function previewTable(title, T) {
  const shown = T.data.slice(0, 10);
  return `<div class="note" style="margin-top:10px"><b>${esc(title)}</b> — ${nf(T.data.length)} ردیف داده؛ پیش‌نمایش ${nf(shown.length)} ردیف اول:</div>
    <div class="xprev"><table><thead><tr><th>سطر</th>${T.hdr.map((h, i) => `<th class="${T.used.has(i) ? '' : 'ignored'}">${esc(h) || '—'}</th>`).join('')}</tr></thead>
    <tbody>${shown.map(r => `<tr><td class="mut">${nf(r.n)}</td>${T.hdr.map((_, i) => `<td>${esc(r.cells[i] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${T.unknown.length ? `<p class="hint">ستون‌های ناشناخته (نادیده گرفته می‌شوند): ${T.unknown.map(esc).join('، ')}</p>` : ''}`;
}
function renderBulk() {
  const box = $('#xbody'), c = X.ctx, single = CFG[c.coll].single;
  if (X.step === 'upload') {
    box.innerHTML = `<h2>بارگذاری اکسل — ${esc(single)} / ${esc(c.title)}</h2>
      <div class="ft-tools"><button type="button" class="ghost sm" data-x="tpl">دانلود قالب اکسل</button></div>
      <label class="drop" id="drop"><input type="file" id="x-file" accept=".xlsx,.xls,.csv" hidden><b>فایل اکسل خود را اینجا بکشید و رها کنید</b><span class="mut">یا کلیک کنید تا بتوانید فایل انتخاب کنید</span></label>
      ${historyHTML(c)}
      <div class="actions"><span class="sp"></span><button type="button" class="ghost" data-x="close">بستن</button></div>`;
  } else if (X.step === 'errors') {
    const u = X.entry, rows = new Set(u.errors.map(e => e.n)).size;
    box.innerHTML = `<h2>خطاهای فایل ${esc(u.fileName)}</h2>
      <div class="badbox"><b>ثبت انجام نشد؛ هیچ ردیفی ذخیره نشد.</b><br>${nf(u.errorCount)} خطا در ${nf(rows)} سطر پیدا شد. فایل را اصلاح و دوباره بارگذاری کنید.</div>
      <div class="xprev"><table><thead><tr><th>سطر اکسل</th><th>ستون</th><th>خطا</th></tr></thead><tbody>
      ${u.errors.map(e => `<tr><td>${nf(e.n)}</td><td>${esc(e.col || '—')}</td><td>${esc(e.msg)}</td></tr>`).join('')}</tbody></table></div>
      ${u.errorCount > u.errors.length ? `<p class="hint">فقط ${nf(u.errors.length)} خطای اول نمایش داده می‌شود.</p>` : ''}
      <div class="actions"><span class="sp"></span><button type="button" class="ghost" data-x="back">بازگشت</button></div>`;
  } else {                                                          // preview
    const P = X.pre;
    box.innerHTML = `<h2>پیش‌نمایش فایل — ${esc(single)} / ${esc(c.title)}</h2>
      <div class="note">فایل: <b>${esc(X.fileName)}</b></div>
      ${previewTable(P.mainName || 'برگه اول', P.T)}
      ${P.missing.length ? `<p class="hint">ستون‌هایی که در فایل نیستند: ${P.missing.map(esc).join('، ')}</p>` : ''}
      ${P.T.map.key < 0 ? `<div class="err">ستون «${esc(c.key.label)}» در فایل پیدا نشد؛ بدون آن اتصال اطلاعات ممکن نیست. از «دانلود قالب اکسل» استفاده کنید.</div>` : ''}
      ${!P.T.data.length ? '<div class="err">فایل هیچ ردیف داده‌ای ندارد.</div>' : ''}
      <p class="hint">با «تأیید»، فایل پردازش می‌شود. اگر خطایی نباشد «ثبت نهایی» فعال می‌شود؛ اگر حتی یک ردیف خطا داشته باشد هیچ‌چیز ثبت نمی‌شود.</p>
      <div class="actions"><span class="sp"></span><button type="button" class="ghost" data-x="cancel">لغو</button>
        <button type="button" class="dark" data-x="confirm" ${P.T.map.key < 0 || !P.T.data.length ? 'disabled' : ''}>تأیید</button></div>`;
  }
}

/* ---------- reading the file ---------- */
async function readFirstSheet(file) {
  if (/\.csv$/i.test(file.name)) return { name: '', rows: parseCSV(await file.text()) };
  if (!window.XLSX) throw new Error('نیاز به اینترنت برای خواندن xlsx؛ فایل را به‌صورت CSV ذخیره کنید.');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), name = wb.SheetNames[0];
  return { name, rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' }) };
}
function readTable(rows, wants) {
  const blank = r => !r.some(c => String(c ?? '').trim() !== '');
  const hi = rows.findIndex(r => !blank(r));
  if (hi < 0) return { hdr: [], data: [], map: {}, used: new Set(), unknown: [], empty: true };
  const hdr = rows[hi].map(h => String(h ?? '').trim()), ci = new Map();
  hdr.forEach((h, i) => { const k = cleanHdr(h); if (k && !ci.has(k)) ci.set(k, i); });
  const find = names => { for (const n of names) { const i = ci.get(cleanHdr(n)); if (i != null) return i; } return -1; };
  const map = {}; wants.forEach(w => { map[w.id] = find(w.names); }); map.row = find(['ردیف']);
  const used = new Set(Object.values(map).filter(i => i >= 0));
  const data = rows.slice(hi + 1).map((cells, i) => ({ n: hi + i + 2, cells })).filter(r => !blank(r.cells.filter((_, i) => i !== map.row)));
  return { hdr, data, map, used, unknown: hdr.filter((h, i) => h && !used.has(i)), hi };
}
const mainWants = ctx => [{ id: 'key', names: ctx.key.alias }, ...ctx.cols.map((c, i) => ({ id: 'c' + i, names: [c.label] }))];
const mainMap = (T, ctx) => ({ key: T.map.key, cols: ctx.cols.map((_, i) => T.map['c' + i]) });

async function loadBulkFile(file) {
  const ctx = X.ctx;
  let sheet;
  try { sheet = await readFirstSheet(file); } catch (e) { return toast(e.message || 'خواندن فایل ناموفق بود؛ فایل معتبر اکسل یا CSV انتخاب کنید.'); }
  if (sheet.rows.every(r => !r.some(c => String(c ?? '').trim() !== ''))) return toast('فایل خالی است.');
  const T = readTable(sheet.rows, mainWants(ctx));
  const missing = ctx.cols.filter((c, i) => T.map['c' + i] < 0).map(c => c.label);
  X = { ctx, step: 'preview', fileName: file.name, fileInfo: await readFile(file), rows: sheet.rows, mainName: sheet.name || 'برگه اول', pre: { T, missing, mainName: sheet.name || 'برگه اول' } };
  openBulkModal();
}

/* ---------- validation ---------- */
const fixNat = v => { v = normDigits(v).replace(/\s/g, ''); return /^\d{8,9}$/.test(v) ? v.padStart(10, '0') : v; };   // Excel drops leading zeros
function guessCol(msg, ctx) {
  if (/همراه/.test(msg)) return 'شماره همراه';
  if (/ایمیل/.test(msg)) return 'ایمیل';
  if (/کد ملی|شناسه ملی/.test(msg)) return ctx.coll === 'people' ? 'کد ملی' : ctx.coll === 'teams' ? (/مسئول/.test(msg) ? 'کد ملی مسئول تیم' : 'شناسه ملی شرکت') : 'شناسه ملی شرکت / کد ملی مسئول تیم / کد ملی شخص';
  return '';
}
function convertCell(f, raw) {
  if (f.k === 'mobile') { raw = normDigits(raw).replace(/[\s-]/g, ''); if (/^9\d{9}$/.test(raw)) raw = '0' + raw; }
  if (f.type === 'select') {
    const o = f.opts().find(([v, l]) => normTxt(l) === normTxt(raw) || normTxt(v) === normTxt(raw));
    return o ? { v: o[0] } : { err: `باید یکی از این مقادیر باشد: ${f.opts().map(x => x[1]).slice(0, 12).join('، ') || '(فهرست خالی است؛ ابتدا باید ثبت شوند)'}` };
  }
  if (f.type === 'multidrop') {
    const out = [];
    for (const part of raw.split(/[،,;؛\n]/).map(s => s.trim()).filter(Boolean)) {
      const o = f.opts().find(([v, l]) => normTxt(l) === normTxt(part) || normTxt(v) === normTxt(part));
      if (!o) return { err: `«${part}» معتبر نیست؛ مقادیر مجاز: ${f.opts().map(x => x[1]).join('، ')} (با «،» جدا شوند).` };
      out.push(o[0]);
    }
    return { v: [...new Set(out)] };
  }
  if (f.type === 'number') {
    const n = Number(normDigits(raw).replace(/[,٬]/g, ''));
    if (isNaN(n)) return { err: 'باید عدد باشد.' };
    if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return { err: `باید بین ${nf(f.min)} و ${nf(f.max ?? '∞')} باشد.` };
    return { v: n };
  }
  return { v: raw };
}

function validateBase(ctx, data, map) {
  const errors = [], ops = [], seen = new Map(), { coll, key } = ctx;
  const keySpec = FIELDS[coll]({}).find(f => f.k === key.field);
  data.forEach(({ n, cells }) => {
    const cell = i => i >= 0 ? String(cells[i] ?? '').trim() : '';
    const E = (col, msg) => errors.push({ n, col, msg }), before = errors.length;
    let kv = cell(map.key); if (coll === 'people') kv = fixNat(kv); else if (coll === 'teams') kv = normDigits(kv);
    if (!kv && !key.auto) return E(key.label, 'الزامی است؛ این ستون، کلید اتصال اطلاعات است و باید تکمیل شود.');
    if (kv && seen.has(kv)) return E(key.label, `تکراری است؛ سطر ${nf(seen.get(kv))} همین مقدار را دارد.`);
    if (kv) seen.set(kv, n);
    const existing = kv ? db[coll].find(r => String(r[key.field] ?? '') === kv) : undefined;
    if (kv && key.auto && !existing) return E(key.label, coll === 'proposals' ? 'پروپوزالی با این شناسه در سامانه نیست؛ برای پروپوزال جدید این خانه را خالی بگذارید.' : 'شرکتی با این شناسه در سامانه نیست؛ برای شرکت جدید این خانه را خالی بگذارید.');
    const rec = existing ? JSON.parse(JSON.stringify(existing)) : { id: uid() };
    if (kv) rec[key.field] = kv;
    ctx.cols.forEach((c, ci) => {
      const f = c.spec, raw = cell(map.cols[ci]);
      if (raw === '') { if (!existing) rec[f.k] = f.def ?? (f.type === 'multidrop' ? [] : ''); return; }
      const r = convertCell(f, raw);
      if (r.err) E(c.label, r.err); else rec[f.k] = r.v;
    });
    if (coll === 'proposals' && rec.rfpId) rec.origin = '';
    [keySpec, ...ctx.cols.map(c => c.spec)].filter(f => f && f.req).forEach(f => {
      if (f.k === 'origin' && coll === 'proposals' && rec.rfpId) return;
      if (!showIfOk(f, rec)) return;
      const col = f.k === key.field ? key.label : f.label;
      if (isEmptyVal(rec[f.k]) && !errors.slice(before).some(e => e.col === col)) E(col, 'الزامی است؛ باید تکمیل شود.');
    });
    if (coll === 'proposals') {
      if (existing?.result === 'approved' && rec.result !== 'approved') E('نتیجه بررسی', 'پروپوزال تأییدشده فقط از بخش «پروژه‌ها» با ذکر دلیل قابل خروج است.');
      if (existing?.result !== 'approved' && rec.result === 'approved') E('نتیجه بررسی', 'ثبت «تأیید» از طریق اکسل ممکن نیست؛ از فرم پروپوزال انجام دهید.');
    }
    if (errors.length === before) { const bad = VALID[coll]?.(rec); if (bad) E(guessCol(bad, ctx), bad + ' — باید طبق قانون اصلاح شود.'); }
    if (errors.length === before) ops.push({ existing, rec, n });
  });
  return { errors, ops };
}

function validateForm(ctx, data, map) {
  if (ctx.repeat) return validateRepeat(ctx, data, map);
  const errors = [], ops = [], seen = new Map(), { coll, key } = ctx;
  data.forEach(({ n, cells }) => {
    const cell = i => i >= 0 ? String(cells[i] ?? '').trim() : '';
    const E = (col, msg) => errors.push({ n, col, msg }), before = errors.length;
    let kv = cell(map.key); if (coll === 'people') kv = fixNat(kv); else if (coll === 'teams') kv = normDigits(kv);
    if (!kv) return E(key.label, 'الزامی است؛ این ستون، کلید اتصال اطلاعات است و باید تکمیل شود.');
    if (seen.has(kv)) return E(key.label, `تکراری است؛ سطر ${nf(seen.get(kv))} همین مقدار را دارد.`);
    seen.set(kv, n);
    const existing = db[coll].find(r => String(r[key.field] ?? '') === kv);
    if (!existing) return E(key.label, 'رکوردی با این مقدار ثبت نشده است؛ ابتدا باید در تب «اطلاعات پایه» ثبت شود.');
    const fd = { ...(existing.fieldData || {}) };
    ctx.cols.forEach((c, ci) => {
      const f = c.field; let raw = cell(map.cols[ci]);
      if (raw === '') { if (isEmptyVal(fd[f.id]) && f.required) E(c.label, 'الزامی است؛ باید تکمیل شود.'); return; }
      if (f.type === 'select') raw = allOptions(f).find(o => normTxt(o) === normTxt(raw)) || raw;
      const e = checkValue(f, raw, id => { const ci2 = ctx.cols.findIndex(x => x.field.id === id); return ci2 >= 0 && cell(map.cols[ci2]) !== '' ? cell(map.cols[ci2]) : (fd[id] ?? ''); });
      if (e) E(c.label, `${e} باید طبق قانون اصلاح شود.`); else fd[f.id] = f.type === 'number' ? normDigits(raw) : raw;
    });
    if (errors.length === before) ops.push({ existing, fd, n });
  });
  return { errors, ops };
}

/* multi-row form: the same id may appear on many rows; the rows of a record in the file replace its previous rows */
function validateRepeat(ctx, data, map) {
  const errors = [], groups = new Map(), { coll, key } = ctx;
  data.forEach(({ n, cells }) => {
    const cell = i => i >= 0 ? String(cells[i] ?? '').trim() : '';
    const E = (col, msg) => errors.push({ n, col, msg }), before = errors.length;
    let kv = cell(map.key); if (coll === 'people') kv = fixNat(kv); else if (coll === 'teams') kv = normDigits(kv);
    if (!kv) return E(key.label, 'الزامی است؛ این ستون، کلید اتصال اطلاعات است و باید تکمیل شود.');
    const existing = db[coll].find(r => String(r[key.field] ?? '') === kv);
    if (!existing) return E(key.label, 'رکوردی با این مقدار ثبت نشده است؛ ابتدا باید در تب «اطلاعات پایه» ثبت شود.');
    const row = {}; let any = false;
    ctx.cols.forEach((c, ci) => {
      const f = c.field; let raw = cell(map.cols[ci]);
      if (raw === '') return;
      any = true;
      if (f.type === 'select') raw = allOptions(f).find(o => normTxt(o) === normTxt(raw)) || raw;
      const e = checkValue(f, raw, id => { const ci2 = ctx.cols.findIndex(x => x.field.id === id); return ci2 >= 0 ? cell(map.cols[ci2]) : ''; });
      if (e) E(c.label, `${e} باید طبق قانون اصلاح شود.`); else row[f.id] = f.type === 'number' ? normDigits(raw) : raw;
    });
    if (!any) return;                                                  // a row with only the id is ignored
    ctx.cols.forEach((c, ci) => { if (c.field.required && cell(map.cols[ci]) === '') E(c.label, 'الزامی است؛ باید تکمیل شود.'); });
    const rk = ctx.form.rowKey, rkv = rk && row[rk] != null ? normDigits(String(row[rk])) : '';
    const g = groups.get(existing) || { rows: [], n, keys: new Map() };
    if (rkv && g.keys.has(rkv)) E(libField(rk).name, `تکراری است؛ سطر ${nf(g.keys.get(rkv))} همین مقدار را برای همین رکورد دارد.`);
    if (errors.length === before) { if (rkv) g.keys.set(rkv, n); g.rows.push(row); groups.set(existing, g); }
  });
  return { errors, ops: [...groups].map(([existing, g]) => ({ existing, rows: g.rows, n: g.n })) };
}
/* whole-file check; job = { coll, scope, colIds, rows } */
function analyze(job) {
  const ctx = ctxFor(job.coll, job.scope, job.colIds);
  const T = readTable(job.rows, mainWants(ctx));
  if (T.map.key < 0) return { errors: [{ n: 1, col: ctx.key.label, msg: 'ستون اتصال در فایل پیدا نشد.' }] };
  const m = mainMap(T, ctx), R = ctx.form ? validateForm(ctx, T.data, m) : validateBase(ctx, T.data, m);
  return { errors: R.errors, plan: { ops: R.ops, ctx } };
}

/* ---------- stages ---------- */
function setEntryError(u, errs) {
  errs.sort((a, b) => a.n - b.n);
  u.status = 'error'; u.errors = errs.slice(0, 500); u.errorCount = errs.length; delete u.rows_;
}
async function startProcessing() {
  const ctx = X.ctx;
  const big = X.fileInfo?.data && X.fileInfo.data.length > 900000;
  const u = { id: uid(), coll: ctx.coll, scope: ctx.form ? ctx.form.id : 'base', colIds: ctx.colIds || null, fileName: X.fileName,
    data: big ? null : (X.fileInfo?.data || null), rows: X.pre.T.data.length, status: 'processing', at: new Date().toISOString(), rows_: X.rows };
  (db.uploads = db.uploads || []).push(u);
  X = { ctx, step: 'upload' }; renderBulk();
  await sleep(800);                                                  // checking all rows happens here
  const r = analyze({ coll: u.coll, scope: u.scope, colIds: u.colIds, rows: u.rows_ });
  if (r.errors.length) { setEntryError(u, r.errors); toast('در فایل خطا پیدا شد؛ «جزئیات خطاها» را ببینید.'); }
  else { u.status = 'ready'; toast('فایل بررسی شد و آماده‌ی ثبت نهایی است.'); }
  save(); if ($('#xdlg').open && X.step === 'upload') renderBulk();
}
function cancelPreview() {
  const big = X.fileInfo?.data && X.fileInfo.data.length > 900000;
  (db.uploads = db.uploads || []).push({ id: uid(), coll: X.ctx.coll, scope: X.ctx.form ? X.ctx.form.id : 'base', fileName: X.fileName,
    data: big ? null : (X.fileInfo?.data || null), rows: X.pre.T.data.length, status: 'cancelled', at: new Date().toISOString() });
  save(); X = { ctx: X.ctx, step: 'upload' }; renderBulk();
}
function finalize(id) {
  const u = db.uploads.find(x => x.id === id); if (!u || u.status !== 'ready') return;
  const r = analyze({ coll: u.coll, scope: u.scope, colIds: u.colIds, rows: u.rows_ });
  if (r.errors.length) { setEntryError(u, r.errors); save(); renderBulk(); return toast('داده‌های سامانه از زمان بررسی تغییر کرده و فایل اکنون خطا دارد.'); }
  commitEntry(u, r.plan);
}
function commitEntry(u, plan) {
  const ctx = plan.ctx; let created = 0, updated = 0; const ids = [];
  plan.ops.forEach(op => {
    if (op.existing === editing?.rec) bulkDirty = true;
    if (ctx.repeat) {
      const rk = ctx.form.rowKey, old = (op.existing.formRows || {})[ctx.form.id] || [];
      let rows = op.rows;
      if (rk) {                                                       // update rows found by the id field, append the rest
        rows = old.map(r => ({ ...r }));
        op.rows.forEach(nr => { const k = normDigits(String(nr[rk] ?? '')), hit = k ? rows.find(r => normDigits(String(r[rk] ?? '')) === k) : null; if (hit) Object.assign(hit, nr); else rows.push(nr); });
      }
      op.existing.formRows = { ...(op.existing.formRows || {}), [ctx.form.id]: rows };
      op.existing.formIds = [...new Set([...(op.existing.formIds || []), ctx.form.id])]; updated++;
    } else if (ctx.form) {
      op.existing.fieldData = op.fd; delete op.existing.formData;
      op.existing.formIds = [...new Set([...(op.existing.formIds || []), ctx.form.id])]; updated++;
    } else if (op.existing) { Object.assign(op.existing, op.rec); updated++; }
    else {
      if (ctx.coll !== 'proposals' && !op.rec.status) op.rec.status = 'active';
      if (ctx.coll === 'teams' && !op.rec.code) op.rec.code = nextTeamCode();
      if (ctx.coll === 'proposals' && !op.rec.code) op.rec.code = nextPropCode();
      db[ctx.coll].push(op.rec); created++; ids.push(op.rec.code);
    }
  });
  Object.assign(u, { status: 'done', created, updated }); delete u.rows_;
  save(); render(); X = { ctx: X.ctx, step: 'upload' }; renderBulk();
  toast(`ثبت نهایی انجام شد: ${nf(created)} مورد جدید و ${nf(updated)} به‌روزرسانی.`);
}

/* ---------- events ---------- */
function closeBulk() {
  if ($('#xdlg').open) $('#xdlg').close();
  if (!bulkDirty) return;                                           // the open record changed: reload its dialog
  bulkDirty = false;
  const act = FT.active, view = FT.view; $('#dlg').close(); openForm(editing.coll, editing.rec); FT.active = act; FT.view = view; renderFT();
}
$('#xdlg').addEventListener('close', closeBulk);
$('#xbody').addEventListener('click', e => {
  const b = e.target.closest('[data-x]'); if (!b || b.disabled) return;
  const a = b.dataset.x, id = b.dataset.id;
  if (a === 'close') closeBulk();
  else if (a === 'tpl') downloadBulkTemplate(X.ctx);
  else if (a === 'back') { X = { ctx: X.ctx, step: 'upload' }; renderBulk(); }
  else if (a === 'errs') { X = { ctx: X.ctx, step: 'errors', entry: db.uploads.find(x => x.id === id) }; renderBulk(); }
  else if (a === 'cancel') cancelPreview();
  else if (a === 'confirm') startProcessing();
  else if (a === 'finalize') finalize(id);
  else if (a === 'dropready') { const u = db.uploads.find(x => x.id === id); if (u) { u.status = 'cancelled'; delete u.rows_; save(); renderBulk(); } }
});
$('#xbody').addEventListener('change', e => { if (e.target.id === 'x-file') { const f = e.target.files[0]; e.target.value = ''; if (f) loadBulkFile(f); } });
$('#xbody').addEventListener('dragover', e => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
$('#xbody').addEventListener('dragleave', e => { const d = e.target.closest('#drop'); if (d) d.classList.remove('over'); });
$('#xbody').addEventListener('drop', e => { const d = e.target.closest('#drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) loadBulkFile(f); });

(db.uploads || []).forEach(u => { if (u.status === 'processing') { u.status = 'cancelled'; delete u.rows_; } });   // interrupted by a reload
(db.uploads || []).forEach(u => { if (u.status === 'ready' && !u.rows_) { u.status = 'cancelled'; } });   // older format
