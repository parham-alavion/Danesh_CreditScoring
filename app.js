'use strict';
/* ---------- state ---------- */
const KEY = 'credit-scoring-v3';
const empty = () => ({ rfps: [], proposals: [], projects: [], teams: [], people: [], fields: [], forms: [], uploads: [], topics: [], models: [], runs: [] });
let db = load();
let view = 'rfps';
let filter = {};           // {rfp: id}
let search = '';
let sort = { i: null, dir: 1 };
let page = 1, size = 5;

function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.rfps) return { ...empty(), ...d }; } catch (e) {}
  return empty();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { toast('ذخیره‌سازی ناموفق بود (احتمالاً حجم فایل زیاد است)'); return false; }
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => (n === '' || n == null) ? '—' : Number(n).toLocaleString('fa-IR');
const fdate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('fa-IR') : '—';
const get = (coll, id) => db[coll].find(x => x.id === id);
const pName = p => p ? (p.name || `${p.first ?? ''} ${p.last ?? ''}`).trim() || '—' : '—';
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

/* ---------- render ---------- */
function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  document.querySelectorAll('#nav .grp').forEach(g => { if (g.querySelector('[data-v="' + view + '"]')) g.classList.add('open'); });
  const c = CFG[view];
  $('#title').textContent = c.title;
  $('#add').style.display = c.canAdd ? '' : 'none';
  $('#add').textContent = '+ ' + (c.addLabel || c.single) + ' جدید';
  $('#export').style.display = c.export ? '' : 'none';
  $('#attrs').style.display = view === 'forms' ? '' : 'none';
  $('#chip').innerHTML = (view === 'proposals' && filter.rfp)
    ? `<span class="chip">فیلتر RFP: ${esc(get('rfps', filter.rfp)?.name || '')}<button data-act="clear-filter" title="حذف فیلتر">×</button></span>` : '';
  $('#sub').textContent = c.sub;
  const q = search.trim();
  let rows = c.rows().filter(r => !q || c.search(r).some(v => String(v ?? '').includes(q)));
  if (sort.i == null || !c.cols[sort.i]) rows = [...rows].reverse();     // no column chosen: newest (last added) on top
  if (sort.i != null && c.cols[sort.i]) {
    const col = c.cols[sort.i];
    const key = r => col[2] ? col[2](r) : plain(col[1](r));
    const coll = new Intl.Collator('fa', { numeric: true });
    rows = [...rows].sort((a, b) => {
      const x = key(a), y = key(b);
      return (typeof x === 'number' && typeof y === 'number' ? x - y : coll.compare(String(x), String(y))) * sort.dir;
    });
  }
  const pages = Math.max(1, Math.ceil(rows.length / size));
  page = Math.min(page, pages);
  const slice = rows.slice((page - 1) * size, page * size);
  if (!rows.length) {
    $('#list').innerHTML = `<div class="empty">${q ? 'موردی پیدا نشد.' : `هنوز ${c.single}ی ثبت نشده است.`}</div>`;
  } else {
    $('#list').innerHTML = `<table><thead><tr>${c.cols.map((x, i) => `<th data-sort="${i}">${x[0]}${SORT_ICON}</th>`).join('')}<th class="nosort">جزئیات</th></tr></thead><tbody>${
      slice.map(r => `<tr>${c.cols.map((x, i) => i === 0
        ? `<td class="t1">${x[1](r)}${c.sub1 && c.sub1(r) ? `<small>${esc(c.sub1(r))}</small>` : ''}</td>`
        : `<td>${x[1](r)}</td>`).join('')}<td class="act">${c.extra ? c.extra(r) : ''}<button class="view" data-act="edit" data-id="${r.id}">${EYE}مشاهده</button></td></tr>`).join('')
    }</tbody></table>`;
  }
  const first = page === 1, last = page === pages;
  $('#pager').innerHTML = `
    <span class="res">${nf(rows.length)} نتیجه</span>
    <span>تعداد نمایش <select id="size">${[5, 10, 20, 50].map(n => `<option${n === size ? ' selected' : ''}>${n}</option>`).join('')}</select></span>
    <span>صفحه ${nf(page)} از ${nf(pages)}</span>
    <span class="nb">
      <button data-pg="1" ${first ? 'disabled' : ''} title="اولین"><svg viewBox="0 0 24 24"><path d="m7 7 5 5-5 5M13 7l5 5-5 5"/></svg></button>
      <button data-pg="${page + 1}" ${last ? 'disabled' : ''} title="بعدی"><svg viewBox="0 0 24 24"><path d="m10 7 5 5-5 5"/></svg></button>
      <button data-pg="${page - 1}" ${first ? 'disabled' : ''} title="قبلی"><svg viewBox="0 0 24 24"><path d="m14 7-5 5 5 5"/></svg></button>
      <button data-pg="${pages}" ${last ? 'disabled' : ''} title="آخرین"><svg viewBox="0 0 24 24"><path d="m11 7-5 5 5 5M17 7l-5 5 5 5"/></svg></button>
    </span>`;
}
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); };
const SORT_ICON = '<svg viewBox="0 0 24 24"><path d="m8 9 4-4 4 4M8 15l4 4 4-4"/></svg>';
const EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
$('#list').addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]'); if (!th) return;
  const i = +th.dataset.sort;
  sort = sort.i === i ? { i, dir: -sort.dir } : { i, dir: 1 };
  render();
});
$('#pager').addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if (b && !b.disabled) { page = +b.dataset.pg; render(); } });
$('#pager').addEventListener('change', e => { if (e.target.id === 'size') { size = +e.target.value; page = 1; render(); } });

/* ---------- form ---------- */
let editing = null; // {coll, rec, isNew}
function openForm(coll, rec, preset = {}) {
  const isNew = !rec;
  rec = rec || { id: uid(), ...preset };
  editing = { coll, rec, isNew, file: undefined };
  const specs = FIELDS[coll](rec);
  $('#dlg-title').textContent = (isNew ? 'افزودن ' : 'ویرایش ') + (CFG[coll].addLabel && isNew ? CFG[coll].addLabel : CFG[coll].single);
  $('#err').textContent = '';
  $('#del').style.display = isNew ? 'none' : '';
  $('#del').textContent = coll === 'projects' ? 'خروج از پروژه' : 'حذف';
  $('#fields').innerHTML = specs.filter(f => f.dlg !== false && !(f.hideNew && isNew)).map(f => {
    if (f.sec) return `<div class="sec">${f.sec}</div>`;
    if (f.type === 'hidden') return `<input type="hidden" name="${f.k}" value="${esc(rec[f.k] ?? '')}">`;
    if (f.static) { const h = f.static(rec); return h ? `<div class="f wide note">${h}</div>` : ''; }
    const v = f.get ? f.get(rec) : (rec[f.k] ?? f.def ?? '');
    const ro = f.ro?.(rec) ? ' readonly' : '';
    let input;
    if (f.type === 'textarea') input = `<textarea name="${f.k}" rows="3">${esc(v)}</textarea>`;
    else if (f.type === 'select') { const os = f.opts(); input = `<select name="${f.k}" data-prev="${esc(v)}"${f.locked?.(rec) ? ' disabled' : ''}${f.ro?.(rec) ? ' class="ro" tabindex="-1"' : ''}>${f.blank != null ? `<option value="">${f.blank}</option>` : ''}${os.map(([ov, ol]) => `<option value="${esc(ov)}"${ov === v ? ' selected' : ''}>${esc(ol)}</option>`).join('')}${v && !os.some(([ov]) => ov === v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : ''}</select>`; }
    else if (f.type === 'multi') input = `<div class="checks">${f.opts().map(([ov, ol]) => `<label><input type="checkbox" name="${f.k}" value="${esc(ov)}"${(v || []).includes(ov) ? ' checked' : ''}>${esc(ol)}</label>`).join('') || '<span class="mut">ابتدا در بخش «اشخاص» شخصی ثبت کنید.</span>'}</div>`;
    else if (f.type === 'multidrop') {
      const sel = f.opts().filter(([ov]) => (v || []).includes(ov)).map(o => o[1]);
      input = `<details class="mdrop"><summary>${esc(sel.join('، ') || '— انتخاب کنید —')}</summary><div class="checks">${f.opts().map(([ov, ol]) => `<label><input type="checkbox" name="${f.k}" value="${esc(ov)}"${(v || []).includes(ov) ? ' checked' : ''}>${esc(ol)}</label>`).join('')}</div></details>`;
    }
    else if (f.type === 'lookup') input = `<div class="lookup" data-lk="${f.k}"><input type="hidden" name="${f.k}" value="${esc(v)}"><input type="text" class="lk-in" autocomplete="off"><button type="button" class="lk-x" title="تغییر متقاضی" hidden>×</button><div class="lk-res" hidden></div></div>`;
    else if (f.type === 'file') input = `<input type="file" name="${f.k}">${rec[f.k] ? `<span class="hint">فایل فعلی: ${esc(rec[f.k].name)}</span>` : ''}`;
    else if (f.type === 'datalist') input = `<input name="${f.k}" list="dl-${f.k}" value="${esc(v)}"><datalist id="dl-${f.k}">${f.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
    else input = `<input name="${f.k}" type="${f.type || 'text'}" value="${esc(v)}"${ro}${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.dir ? ` dir="${f.dir}" style="text-align:right"` : ''}>`;
    const show = f.showIf ? ` data-show-k="${f.showIf[0]}" data-show-v="${[].concat(f.showIf[1]).join('|')}"` : '';
    const lbl = f.labelBy ? (f.labelBy[1][rec[f.labelBy[0]]] || f.label) : f.label, lby = f.labelBy ? ` data-lby-k="${f.labelBy[0]}" data-lby-m="${esc(JSON.stringify(f.labelBy[1]))}" data-lby-d="${esc(f.label)}"` : '';
    return `<div class="f${f.wide ? ' wide' : ''}"${show}><label class="l${f.req ? ' req' : ''}"${lby}>${lbl}</label>${input}${f.hint ? `<span class="hint">${f.hint}</span>` : ''}</div>`;
  }).join('');
  syncConditional();
  initLookups(rec);
  initFormTabs(coll, rec);
  $('#dlg').showModal();
}
function syncConditional() {
  document.querySelectorAll('#fields [data-show-k]').forEach(el => {
    const src = $(`#fields [name="${el.dataset.showK}"]`);
    el.style.display = src && el.dataset.showV.split('|').includes(src.value) ? '' : 'none';
  });
  document.querySelectorAll('#fields [data-lby-k]').forEach(l => {                    // label follows another field's value
    const src = $(`#fields [name="${l.dataset.lbyK}"]`), m = JSON.parse(l.dataset.lbyM);
    l.textContent = (src && m[src.value]) || l.dataset.lbyD;
  });
}
/* ---------- lookup field: search existing records of the chosen kind by name or code ---------- */
const lkSpec = box => FIELDS[editing.coll]({}).find(f => f.k === box.dataset.lk);
const lkType = box => $(`#fields [name="${lkSpec(box).typeKey || 'contractorType'}"]`)?.value || '';
const lkPool = box => lkSpec(box).pool(lkType(box)) || [];
const lkLabel = it => it ? `${it.name}${it.code ? ' — ' + it.code : ''}` : '';
function lkSetNat(box, it) {                                    // proposals: the applicant's national code is copied from the chosen record
  if (lkSpec(box).k !== 'applicantId') return;
  const nat = $('#fields [name="nationalCode"]'); if (nat) nat.value = it ? it.code : '';
}
function lkRefresh(box, rec) {
  const hid = box.querySelector('input[type=hidden]'), inp = box.querySelector('.lk-in'), x = box.querySelector('.lk-x');
  const type = lkType(box), it = hid.value ? lkPool(box).find(p => p.id === hid.value) : null;
  if (hid.value && !it) hid.value = '';
  inp.disabled = !type; inp.readOnly = !!it; x.hidden = !it;
  inp.value = it ? lkLabel(it) : '';
  inp.placeholder = type ? 'جست‌وجو با نام یا شناسه...' : 'ابتدا نوع متقاضی را انتخاب کنید';
  lkSetNat(box, it);
}
function initLookups(rec) { document.querySelectorAll('#fields .lookup').forEach(b => lkRefresh(b, rec)); }
$('#fields').addEventListener('input', e => {
  if (!e.target.classList.contains('lk-in')) return;
  const box = e.target.closest('.lookup'), res = box.querySelector('.lk-res'), q = normTxt(e.target.value);
  const list = lkPool(box).filter(p => !q || p.find.some(v => normTxt(v).includes(q))).slice(0, 8);
  res.innerHTML = list.length ? list.map(p => `<div data-id="${esc(p.id)}">${esc(lkLabel(p))}</div>`).join('') : '<div class="mut">موردی پیدا نشد.</div>';
  res.hidden = false;
});
$('#fields').addEventListener('click', e => {
  const box = e.target.closest('.lookup'); if (!box) return;
  if (e.target.closest('.lk-x')) { box.querySelector('input[type=hidden]').value = ''; lkRefresh(box); box.querySelector('.lk-in').focus(); return; }
  const item = e.target.closest('.lk-res [data-id]');
  if (item) { box.querySelector('input[type=hidden]').value = item.dataset.id; box.querySelector('.lk-res').hidden = true; lkRefresh(box); }
});
document.addEventListener('click', e => { if (!e.target.closest('.lookup')) document.querySelectorAll('.lk-res').forEach(r => r.hidden = true); });
$('#fields').addEventListener('change', e => {
  if (e.target.name === 'contractorType' || e.target.name === 'kind') document.querySelectorAll('#fields .lookup').forEach(b => { if ((lkSpec(b).typeKey || 'contractorType') === e.target.name) { b.querySelector('input[type=hidden]').value = ''; lkRefresh(b); } });
  syncConditional();
  const t = e.target;
  const md = t.closest?.('details.mdrop');                            // multi-select dropdown: show the chosen items in its header
  if (md) md.querySelector('summary').textContent = [...md.querySelectorAll('input:checked')].map(i => i.parentElement.textContent.trim()).join('، ') || '— انتخاب کنید —';
  if (!editing) return;
  if (editing.coll === 'proposals' && t.name === 'rfpId') {          // origin follows the chosen RFP
    const o = $('#fields [name="origin"]'), r = get('rfps', t.value);
    if (r) { if (r.origin && ![...o.options].some(x => x.value === r.origin)) o.add(new Option(r.origin, r.origin)); o.value = r.origin; o.readOnly = true; o.classList.add('ro'); o.tabIndex = -1; } else { o.readOnly = false; o.classList.remove('ro'); o.tabIndex = 0; }
  }
  if (editing.coll === 'proposals' && t.name === 'result') {         // every outcome needs a second confirmation
    const label = RESULT[t.value];
    const msg = t.value === 'approved'
      ? 'با تأیید، یک پروژه برای این پروپوزال ثبت می‌شود و از همین بخش قابل بازگشت نیست (فقط از بخش «پروژه‌ها» و با ذکر دلیل). ادامه می‌دهید؟'
      : `نتیجه بررسی به «${label}» تغییر کند؟`;
    if (!confirm(msg)) t.value = t.dataset.prev; else t.dataset.prev = t.value;
  }
});
$('#cancel').onclick = () => $('#dlg').close();

const readFile = f => new Promise(res => {
  if (f.size > 1.5 * 1024 * 1024) return res({ name: f.name, size: f.size, data: null, big: true });
  const r = new FileReader(); r.onload = () => res({ name: f.name, size: f.size, data: r.result }); r.readAsDataURL(f);
});

$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const { coll, rec, isNew } = editing;
  const specs = FIELDS[coll](rec).filter(f => f.k && f.dlg !== false && !(f.hideNew && isNew));
  const fd = new FormData($('#form'));
  const out = { ...rec };
  for (const f of specs) {
    if (f.locked?.(rec)) out[f.k] = rec[f.k];
    else if (f.type === 'multi' || f.type === 'multidrop') out[f.k] = fd.getAll(f.k);
    else if (f.type === 'file') { const file = fd.get(f.k); if (file && file.size) { out[f.k] = await readFile(file); if (out[f.k].big) toast('فایل بزرگ‌تر از ۱٫۵ مگابایت است؛ فقط نام آن ذخیره شد.'); } }
    else if (f.type === 'number') out[f.k] = fd.get(f.k) === '' ? '' : Number(fd.get(f.k));
    else out[f.k] = (fd.get(f.k) ?? '').toString().trim();
  }
  if (coll === 'proposals' && !isNew && rec.code) out.code = rec.code;   // the system id is never edited
  // validation (base fields first; errors switch back to the base tab)
  const baseErr = (() => {
    for (const f of specs) {
      if (!showIfOk(f, out)) continue;
      if (f.req && (!out[f.k] || (Array.isArray(out[f.k]) && !out[f.k].length))) return `«${f.label}» الزامی است.`;
      if (f.type === 'number' && out[f.k] !== '' && ((f.min != null && out[f.k] < f.min) || (f.max != null && out[f.k] > f.max)))
        return `«${f.label}» باید بین ${nf(f.min)} و ${nf(f.max ?? '∞')} باشد.`;
    }
    const bad = VALID[coll]?.(out); if (bad) return bad;
    if ('code' in out && out.code && db[coll].some(x => x.code === out.code && x.id !== out.id)) return 'این شناسه (ID) تکراری است.';
    return '';
  })();
  if (baseErr) { showBaseTab(); return ($('#err').textContent = baseErr); }
  if ((coll === 'people' || coll === 'teams') && !out.status) out.status = 'active';  const ft = collectForms();                                          // data of the selected information forms
  if (ft?.err) return ($('#err').textContent = ft.err);
  if (ft) { out.formIds = ft.formIds; out.fieldData = ft.fieldData; out.formRows = ft.formRows; delete out.formData; }
  $('#err').textContent = '';
  if (coll === 'teams' && !out.code) out.code = nextTeamCode();       // every company gets a system id
  if (coll === 'proposals' && !out.code) out.code = nextPropCode();   // every proposal gets a system id (prop-1, prop-2, ...)
  let madeProject = false;
  if (coll === 'proposals') {
    if (out.rfpId) out.origin = '';                                   // origin is read from the RFP
    if (out.result === 'approved' && !db.projects.some(p => p.proposalId === out.id)) {
      db.projects.push({ id: uid(), proposalId: out.id, progress: 'not_started', startDate: '', endDate: '', contractAmount: '', paidAmount: '', physicalProgress: '' });
      madeProject = true;
    }
  }
  if (isNew) db[coll].push(out); else db[coll][db[coll].findIndex(x => x.id === out.id)] = out;
  if (save()) { $('#dlg').close(); render(); if (madeProject) toast('پروژه در بخش «پروژه‌ها» ثبت شد.'); else if (coll === 'teams' && isNew) toast(`شرکت ثبت شد؛ شناسه شرکت: ${out.code}`); }
});

/* ---------- actions ---------- */
function remove(coll, id) {
  const label = { rfps: 'RFP', proposals: 'پروپوزال', teams: 'تیم', people: 'شخص' }[coll];
  if (coll === 'proposals' && db.projects.some(p => p.proposalId === id)) return alert('این پروپوزال به‌عنوان پروژه ثبت شده است. ابتدا باید از بخش «پروژه‌ها» با ذکر دلیل از پروژه خارج شود.');
  if (coll === 'teams' && db.proposals.some(p => p.teamId === id)) return alert('این تیم یا شرکت متقاضی یک یا چند پروپوزال است و حذف نمی‌شود.');
  if (coll === 'people' && db.proposals.some(p => p.personId === id)) return alert('این شخص متقاضی یک یا چند پروپوزال است و حذف نمی‌شود.');
  if (!confirm(`این ${label} حذف شود؟`)) return;
  db[coll] = db[coll].filter(x => x.id !== id);
  if (coll === 'rfps') {                                              // proposals keep their origin, RFP becomes null
    const origin = get('rfps', id)?.origin;
    db.proposals.forEach(p => { if (p.rfpId === id) { p.origin = origin ?? ''; p.rfpId = ''; } });
  }
  if (coll === 'teams') db.proposals.forEach(p => { if (p.reviewer === 't:' + id) p.reviewer = ''; });
  if (coll === 'people') {
    db.teams.forEach(t => t.members = (t.members || []).filter(m => m !== id));
    db.proposals.forEach(p => { ['evaluatorId', 'coordinatorId'].forEach(k => { if (p[k] === id) p[k] = ''; }); if (p.reviewer === 'p:' + id) p.reviewer = ''; });
  }
  save(); render();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
  e.preventDefault();
  const { act, id } = b.dataset;
  const coll = CFG[view].coll;
  if (act === 'edit') CFG[view].open ? CFG[view].open(get(coll, id)) : openForm(coll, get(coll, id));
  else if (act === 'proposals-of') { filter = { rfp: id }; setView('proposals'); }
  else if (act === 'new-proposal') { filter = {}; view = 'proposals'; openForm('proposals', null, { rfpId: id }); render(); }
  else if (act === 'clear-filter') { filter = {}; render(); }
});
document.addEventListener('change', e => {
  const s = e.target.closest('select[data-act="progress"]'); if (!s) return;
  get('projects', s.dataset.id).progress = s.value; save(); toast('وضعیت پیشرفت ذخیره شد.');
});
$('#attrs').onclick = () => openAttrs();
$('#add').onclick = () => CFG[view].open ? CFG[view].open(null) : openForm(CFG[view].coll, null);
$('#export').onclick = () => {                                       // download the whole list (with ids) as Excel
  const c = CFG[view]; if (!c.export) return;
  const head = c.export.cols.map(x => x[0]), rows = c.rows().map(r => c.export.cols.map(x => x[1](r) ?? ''));
  if (window.XLSX) {
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...rows]), 'لیست');
    XLSX.writeFile(wb, c.export.name + '.xlsx');
  } else {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' })); a.download = c.export.name + '.csv'; a.click();
  }
  toast(`${nf(rows.length)} ردیف در فایل خروجی قرار گرفت.`);
};
$('#q').oninput = e => { search = e.target.value; page = 1; render(); };
$('#nav').onclick = e => {
  const g = e.target.closest('.gh'); if (g) return g.parentElement.classList.toggle('open');          // collapse / expand a menu group
  const b = e.target.closest('button[data-v]'); if (b) { if (b.dataset.v !== 'proposals') filter = {}; setView(b.dataset.v); }
};
function setView(v) { view = v; search = ''; sort = { i: null, dir: 1 }; page = 1; $('#q').value = ''; render(); }
$('#del').onclick = () => {
  const { coll, rec } = editing;
  if (coll !== 'projects') { $('#dlg').close(); return remove(coll, rec.id); }
  // leaving a project requires a reason; the proposal goes back to "needs documents / re-review"
  const reason = (prompt('دلیل خروج از پروژه را بنویسید (الزامی):') || '').trim();
  if (!reason) return toast('خروج از پروژه بدون ذکر دلیل ممکن نیست.');
  if (!confirm('پروژه حذف می‌شود و نتیجه بررسی پروپوزال به «نیاز به تکمیل مدارک و بررسی مجدد» تغییر می‌کند. ادامه می‌دهید؟')) return;
  const p = get('proposals', rec.proposalId);
  if (p) { p.result = 'needs_docs'; p.exitLog = [...(p.exitLog || []), { date: new Date().toISOString().slice(0, 10), reason }]; }
  db.projects = db.projects.filter(x => x.id !== rec.id);
  save(); $('#dlg').close(); render(); toast('پروژه خارج شد و پروپوزال برای بررسی مجدد برگشت.');
};

