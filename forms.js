'use strict';
/* "فرم‌های دریافت اطلاعات": reusable field library (db.fields) + forms made of those fields (db.forms). */

const FTYPE = { number: 'عدد', string: 'رشته', select: 'انتخابی (لیست کشویی)' };
const FSUBJECT = ['مشخصات هویتی و تماس', 'سابقهٔ مالی', 'سابقهٔ پروژه', 'سابقهٔ علمی و پژوهشی', 'سابقهٔ تحصیلی', 'سابقهٔ شغلی و تجربهٔ کاری', 'مالکیت فکری و دانش فنی', 'توان فنی و تجهیزات', 'تیم و منابع انسانی', 'مجوزها و گواهی‌ها', 'سایر'];
const FTARGET = { people: 'اشخاص', teams: 'شرکت (تیم)', proposals: 'پروپوزال (پروژه)' };
const formFor = (f, coll) => !f.target || f.target === coll;   // forms without a section (older ones) show everywhere
const FTYPE_CLS = { number: 'p-blue', string: '', select: 'p-dark' };
const has = v => v !== '' && v != null;
const today = () => new Date().toISOString().slice(0, 10);
const libField = id => db.fields.find(f => f.id === id);
const formFields = f => f.fieldIds.map(libField).filter(Boolean);
const usageOf = id => db.forms.filter(f => f.fieldIds.includes(id)).length;

/* ---------- conditional rule: «if another attribute's value ..., then this rule» ---------- */
const COND_OPS = {
  has: 'مقدار داشته باشد', empty: 'مقدار نداشته باشد', eq: 'برابر باشد با', ne: 'برابر نباشد با',
  gt: 'بزرگ‌تر باشد از', lt: 'کوچک‌تر باشد از', digits: 'تعداد رقمش برابر باشد با',
  startsWith: 'شروع شود با', endsWith: 'پایان یابد با', contains: 'شامل باشد',
  minLen: 'حداقل این تعداد کاراکتر داشته باشد', maxLen: 'حداکثر این تعداد کاراکتر داشته باشد',
};
const COND_BY_TYPE = {
  number: ['has', 'empty', 'eq', 'ne', 'gt', 'lt', 'digits', 'startsWith', 'endsWith'],
  string: ['has', 'empty', 'eq', 'ne', 'contains', 'startsWith', 'endsWith', 'minLen', 'maxLen'],
  select: ['has', 'empty', 'eq', 'ne'],
};
const condNeedsValue = op => op !== 'has' && op !== 'empty';
function condMatch(c, raw) {
  const dep = libField(c.fieldId); if (!dep) return false;
  const v = String(raw ?? '').trim(), isNum = dep.type === 'number', s = isNum ? normDigits(v) : v;
  const t = String(c.value ?? '').trim(), tn = isNum ? normDigits(t) : t;
  const same = () => isNum && s !== '' && !isNaN(Number(s)) && !isNaN(Number(tn)) ? Number(s) === Number(tn) : normTxt(s) === normTxt(tn);
  switch (c.op) {
    case 'has': return v !== '';
    case 'empty': return v === '';
    case 'eq': return v !== '' && same();
    case 'ne': return !(v !== '' && same());
    case 'gt': return v !== '' && !isNaN(Number(s)) && Number(s) > Number(tn);
    case 'lt': return v !== '' && !isNaN(Number(s)) && Number(s) < Number(tn);
    case 'digits': return /^\d+$/.test(s) && s.length === Number(tn);
    case 'startsWith': return v !== '' && s.startsWith(tn);
    case 'endsWith': return v !== '' && s.endsWith(tn);
    case 'contains': return v !== '' && normTxt(s).includes(normTxt(tn));
    case 'minLen': return v.length >= Number(tn) && v !== '';
    case 'maxLen': return v !== '' && v.length <= Number(tn);
  }
  return false;
}
/* the rule that applies to f right now; getVal(id) returns the current value of another attribute in the same record / row */
function effRule(f, getVal) {
  const c = f.cond;
  if (c && c.on && getVal && condMatch(c, getVal(c.fieldId))) return c.rule || {};
  return f.rule || {};
}
const allOptions = f => [...new Set([...((f.rule || {}).options || []), ...((f.cond && f.cond.on && f.cond.rule && f.cond.rule.options) || [])])];
function condText(f) {
  const c = f.cond; if (!c || !c.on) return '';
  const dep = libField(c.fieldId); if (!dep) return '';
  return `اگر «${dep.name}» ${COND_OPS[c.op]}${condNeedsValue(c.op) ? ' «' + c.value + '»' : ''} آنگاه: ${ruleText({ ...f, cond: null, rule: c.rule })}`;
}

function ruleText(f) {
  const r = f.rule || {}, p = [];
  if (f.type === 'number') {
    if (has(r.digits)) p.push(`${nf(r.digits)} رقم`);
    if (has(r.startsWith)) p.push(`شروع با ${r.startsWith}`);
    if (has(r.endsWith)) p.push(`پایان با ${r.endsWith}`);
    if (has(r.min) && has(r.max)) p.push(`بازه ${nf(r.min)} تا ${nf(r.max)}`);
    else if (has(r.min)) p.push(`حداقل ${nf(r.min)}`);
    else if (has(r.max)) p.push(`حداکثر ${nf(r.max)}`);
  } else if (f.type === 'string') {
    if (has(r.minLen) && has(r.maxLen)) p.push(`${nf(r.minLen)} تا ${nf(r.maxLen)} کاراکتر`);
    else if (has(r.minLen)) p.push(`حداقل ${nf(r.minLen)} کاراکتر`);
    else if (has(r.maxLen)) p.push(`حداکثر ${nf(r.maxLen)} کاراکتر`);
  } else if (f.type === 'select') {
    p.push(`گزینه‌ها: ${(r.options || []).join('، ')}`);
  }
  let out = p.length ? p.join(' · ') : 'بدون قانون';
  const ct = condText(f);
  return ct ? out + ' — ' + ct : out;
}

CFG.forms = {
  title: 'فرم‌های دریافت اطلاعات',
  sub: 'فرم‌های گردآوری اطلاعات را بسازید؛ مشخصه‌های ثبت‌شده را می‌توان در فرم‌های دیگر دوباره استفاده کرد.',
  coll: 'forms', single: 'فرم', canAdd: 1,
  open: rec => openBuilder(rec),
  rows: () => db.forms,
  cols: [
    ['عنوان فرم', f => esc(f.name) + (f.repeat ? ' ' + badge('چندردیفی', 'p-dark') : '')],
    ['مربوط به', f => f.target ? badge(FTARGET[f.target], 'p-blue') : dash, f => f.target || ''],
    ['موضوع', f => f.subject ? badge(f.subject, '') : dash, f => f.subject || ''],
    ['توضیحات', f => orNone(f.desc)],
    ['مشخصه‌ها', f => `${nf(f.fieldIds.length)} مشخصه<small class="sm">${formFields(f).map(x => esc(x.name)).join('، ')}</small>`, f => f.fieldIds.length],
    ['آخرین تغییر', f => fdate(f.updatedAt), f => f.updatedAt || ''],
  ],
  search: f => [f.name, f.desc, f.subject, f.profile, FTARGET[f.target], ...formFields(f).map(x => x.name)],
};

/* ---------- builder dialog ---------- */
let B = null; // { rec, isNew, draft:{name,desc,fieldIds}, newOpen, newName }

function openBuilder(rec) {
  B = { rec, isNew: !rec, newOpen: false, newName: '',
    draft: rec ? { name: rec.name, target: rec.target || '', repeat: !!rec.repeat, rowKey: rec.rowKey || '', desc: rec.desc || '', subject: rec.subject || '', profile: rec.profile || '', fieldIds: [...rec.fieldIds] } : { name: '', target: '', repeat: false, rowKey: '', desc: '', subject: '', profile: '', fieldIds: [] } };
  $('#bbody').innerHTML = `
    <h2>${B.isNew ? 'ایجاد فرم جدید' : 'ویرایش فرم'}</h2>
    <div class="tabs" style="margin-bottom:16px">
      <button type="button" class="tab on" data-b="tab" data-t="info">اطلاعات کلی</button>
      <button type="button" class="tab" data-b="tab" data-t="fields">مشخصه‌های فرم <span class="cnt" id="b-count"></span></button>
    </div>
    <div class="grid" id="pane-info">
      <div class="f wide"><label class="l req">عنوان فرم</label><input id="b-name" value="${esc(B.draft.name)}"></div>
      <div class="f wide"><label class="l req">مربوط به</label><select id="b-target"><option value="">— انتخاب کنید —</option>${toOpts(FTARGET).map(([v, l]) => `<option value="${v}"${B.draft.target === v ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="hint">فرم فقط در دیالوگ ثبت همین بخش قابل انتخاب و تکمیل است.</span></div>
      <div class="f wide"><label class="l">موضوع فرم</label><select id="b-subject"><option value="">— بدون موضوع —</option>${FSUBJECT.map(x => `<option${B.draft.subject === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
      <div class="f wide"><label class="l">شناسنامه فرم</label><textarea id="b-profile" rows="5" placeholder="هر توضیحی دربارهٔ این فرم؛ مثلاً هدف، منبع اطلاعات یا نکات تکمیل">${esc(B.draft.profile)}</textarea></div>
    </div>
    <div id="pane-fields" hidden>
      <div class="selbox"><div class="selh">مشخصه‌های انتخاب‌شده برای این فرم</div><div id="b-list"></div></div>
      <div class="selh" style="margin-top:16px">انتخاب از مشخصه‌های ثبت‌شده</div>
      <div class="f wide"><input id="b-search" type="search" placeholder="جستجو بین مشخصه‌های ثبت‌شده..."></div>
      <div class="results" id="b-results"></div>
    </div>
    <div class="err" id="b-err"></div>
    <div class="actions">
      <button type="button" class="ghost danger" data-b="delform" style="${B.isNew ? 'display:none' : ''}">حذف فرم</button>
      <span class="sp"></span>
      <button type="button" class="ghost" data-b="close">انصراف</button>
      <button type="button" class="dark" data-b="saveform">ذخیره</button>
    </div>`;
  renderBList(); renderBResults();
  $('#bdlg').showModal();
}

function setBTab(t) {
  $('#pane-info').hidden = t !== 'info'; $('#pane-fields').hidden = t !== 'fields';
  $('#bbody').querySelectorAll('[data-b="tab"]').forEach(x => x.classList.toggle('on', x.dataset.t === t));
}
function renderBList() {
  const fs = B.draft.fieldIds.map(libField).filter(Boolean);
  $('#b-count').textContent = `(${nf(fs.length)})`;
  $('#b-list').innerHTML = fs.length ? fs.map((f, i) => `
    <div class="frow">
      <span class="mut">${nf(i + 1)}</span>
      <div class="grow"><div class="nm">${esc(f.name)}</div><div class="rt">${esc(ruleText(f))}</div></div>
      ${f.required ? badge("اجباری", "p-warn") : ""}${badge(FTYPE[f.type], FTYPE_CLS[f.type])}
      <button type="button" data-b="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="بالا">↑</button>
      <button type="button" data-b="down" data-i="${i}" ${i === fs.length - 1 ? 'disabled' : ''} title="پایین">↓</button>
      <button type="button" data-b="rm" data-i="${i}" title="حذف از فرم">×</button>
    </div>`).join('') : '<div class="mut">هنوز مشخصه‌ای به این فرم اضافه نشده است.</div>';
  renderBRowKey();
}

/* which field identifies a row of a multi-row form (e.g. the member's national code) */
function renderBRowKey() {
  const box = $('#b-rowkey'); if (!box) return;
  if (!B.draft.repeat) { box.innerHTML = ''; B.draft.rowKey = ''; return; }
  const fs = B.draft.fieldIds.map(libField).filter(Boolean);
  if (B.draft.rowKey && !fs.some(f => f.id === B.draft.rowKey)) B.draft.rowKey = '';
  box.innerHTML = `<label class="l">مشخصهٔ شناسه‌ی هر ردیف (مثلاً کد ملی عضو)</label><select id="b-rowkey-sel"><option value="">— بدون شناسه: ردیف‌های فایل جایگزین ردیف‌های قبلی می‌شوند —</option>${fs.map(f => `<option value="${f.id}"${B.draft.rowKey === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select><span class="hint">با این مشخصه، ردیف تکراری برای یک مورد پذیرفته نمی‌شود و بارگذاری اکسل، ردیف‌های موجود را با همین مشخصه پیدا و به‌روز می‌کند (به‌جای جایگزینی همه‌ی ردیف‌ها).</span>`;
}
function renderBResults() {
  const q = ($('#b-search')?.value || '').trim().toLowerCase();
  const list = db.fields.filter(f => !B.draft.fieldIds.includes(f.id) && (!q || f.name.toLowerCase().includes(q)));
  $('#b-results').innerHTML = list.length ? list.map(f => `
    <div class="frow">
      <div class="grow"><div class="nm">${esc(f.name)}</div><div class="rt">${esc(ruleText(f))} · در ${nf(usageOf(f.id))} فرم</div></div>
      ${f.required ? badge("اجباری", "p-warn") : ""}${badge(FTYPE[f.type], FTYPE_CLS[f.type])}
      <button type="button" data-b="add" data-id="${f.id}">افزودن</button>
    </div>`).join('')
    : `<div class="mut">${q ? 'مشخصه‌ای با این نام ثبت نشده است.' : 'مشخصهٔ دیگری برای افزودن وجود ندارد. از «لیست مشخصه‌ها» می‌توانید مشخصهٔ جدید تعریف کنید.'}</div>`;
}

function ruleInputs(type, r = {}, p = 'r') {
  const v = k => esc(r[k] ?? '');
  if (type === 'number') return `
    <div class="f"><label class="l">تعداد رقم</label><input id="${p}-digits" inputmode="numeric" value="${v('digits')}"></div>
    <div class="f"><label class="l">شروع با</label><input id="${p}-start" inputmode="numeric" dir="ltr" style="text-align:right" value="${v('startsWith')}"></div>
    <div class="f"><label class="l">پایان با</label><input id="${p}-end" inputmode="numeric" dir="ltr" style="text-align:right" value="${v('endsWith')}"></div>
    <div class="f"><label class="l">بازه: از</label><input id="${p}-min" inputmode="decimal" value="${v('min')}"></div>
    <div class="f"><label class="l">بازه: تا</label><input id="${p}-max" inputmode="decimal" value="${v('max')}"></div>`;
  if (type === 'string') return `
    <div class="f"><label class="l">حداقل تعداد کاراکتر</label><input id="${p}-minlen" inputmode="numeric" value="${v('minLen')}"></div>
    <div class="f"><label class="l">حداکثر تعداد کاراکتر</label><input id="${p}-maxlen" inputmode="numeric" value="${v('maxLen')}"></div>`;
  return `<div class="f wide"><label class="l req">مقادیر قابل قبول</label><textarea id="${p}-opts" rows="4" placeholder="هر گزینه در یک خط">${esc((r.options || []).join('\n'))}</textarea><span class="hint">حداقل دو گزینه</span></div>`;
}
$('#bbody').addEventListener('input', e => {
  if (e.target.id === 'b-name') B.draft.name = e.target.value;
  else if (e.target.id === 'b-subject') B.draft.subject = e.target.value;
  else if (e.target.id === 'b-profile') B.draft.profile = e.target.value;
  else if (e.target.id === 'b-target') B.draft.target = e.target.value;
  else if (e.target.id === 'b-search') renderBResults();
});
$('#bbody').addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
  const a = b.dataset.b, i = +b.dataset.i, ids = B.draft.fieldIds;
  if (a === 'close') $('#bdlg').close();
  else if (a === 'tab') setBTab(b.dataset.t);
  else if (a === 'add') { ids.push(b.dataset.id); renderBList(); renderBResults(); }
  else if (a === 'rm') { ids.splice(i, 1); renderBList(); renderBResults(); }
  else if (a === 'up') { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; renderBList(); }
  else if (a === 'down') { [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; renderBList(); }
  else if (a === 'saveform') {
    const name = B.draft.name.trim();
    if (!name) return (setBTab('info'), $('#b-err').textContent = 'عنوان فرم الزامی است.');
    if (!B.draft.target) return (setBTab('info'), $('#b-err').textContent = 'مشخص کنید فرم مربوط به اشخاص، شرکت یا پروپوزال است.');
    if (!ids.length) return (setBTab('fields'), $('#b-err').textContent = 'حداقل یک مشخصه به فرم اضافه کنید.');
    const rec = { ...(B.rec || { id: uid() }), name, target: B.draft.target, repeat: !!B.draft.repeat, rowKey: B.draft.repeat ? B.draft.rowKey : '', desc: B.draft.desc.trim(), subject: B.draft.subject, profile: B.draft.profile.trim(), fieldIds: [...ids], updatedAt: today() };
    if (B.isNew) db.forms.push(rec); else db.forms[db.forms.findIndex(x => x.id === rec.id)] = rec;
    if (save()) { $('#bdlg').close(); render(); toast('فرم ذخیره شد.'); }
  }
  else if (a === 'delform') {
    if (!confirm('این فرم حذف شود؟ مشخصه‌های ثبت‌شده در کتابخانه باقی می‌مانند.')) return;
    db.forms = db.forms.filter(x => x.id !== B.rec.id); save(); $('#bdlg').close(); render();
  }
});

/* ---------- attribute list dialog: define a new attribute (مشخصه) and edit existing ones ---------- */
let A = null; // { q, newOpen, editId, newName }

function openAttrs() {
  A = { q: '', newOpen: false, editId: null, newName: '' };
  $('#abody').innerHTML = `
    <h2>لیست مشخصه‌ها</h2>
    <div class="fhead"><span class="mut">مشخصه‌ها در همهٔ فرم‌ها دوباره استفاده می‌شوند.</span><button type="button" class="ghost" data-a="newtoggle">+ تعریف مشخصهٔ جدید</button></div>
    <div id="a-new"></div>
    <div class="f wide"><input id="a-search" type="search" placeholder="جستجو بین مشخصه‌ها..."></div>
    <div class="results" id="a-list"></div>
    <div class="actions"><span class="sp"></span><button type="button" class="ghost" data-a="close">بستن</button></div>`;
  renderAList(); renderANew();
  $('#adlg').showModal();
}
function renderAList() {
  const q = normTxt(A.q);
  const list = db.fields.filter(f => !q || normTxt(f.name).includes(q));
  $('#a-list').innerHTML = list.length ? list.map(f => `
    <div class="frow">
      <div class="grow"><div class="nm">${esc(f.name)}</div><div class="rt">${esc(ruleText(f))} · در ${nf(usageOf(f.id))} فرم</div></div>
      ${f.required ? badge('اجباری', 'p-warn') : ''}${badge(FTYPE[f.type], FTYPE_CLS[f.type])}
      <button type="button" data-a="edit" data-id="${f.id}">ویرایش</button>
    </div>`).join('') : `<div class="mut">${q ? 'مشخصه‌ای با این نام ثبت نشده است.' : 'هنوز مشخصه‌ای تعریف نشده است.'}</div>`;
}
/* existing attributes whose name looks like the one being typed (so the user reuses instead of re-creating) */
function similarFields(name) {
  const q = normTxt(name); if (q.length < 2) return [];
  const toks = q.split(' ').filter(w => w.length > 1);
  return db.fields.filter(f => f.id !== A.editId).map(f => {
    const n = normTxt(f.name); let sc = 0;
    if (n === q) sc = 100; else if (n.includes(q) || q.includes(n)) sc = 50;
    else sc = toks.filter(w => n.includes(w.length > 3 ? w.slice(0, -1) : w)).length * 10;   // «مقاله» also finds «مقالات»
    return { f, sc };
  }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 5).map(x => x.f);
}
function renderASimilar() {
  const box = $('#nf-similar'); if (!box) return;
  const list = similarFields($('#nf-name').value);
  box.innerHTML = list.length ? `<div class="note"><b>مشخصهٔ مشابه از قبل ثبت شده است.</b> اگر یکی از این‌ها همان مشخصهٔ موردنظر شماست، دوباره تعریفش نکنید.</div>` + list.map(f => `
    <div class="frow">
      <div class="grow"><div class="nm">${esc(f.name)}</div><div class="rt">${esc(ruleText(f))} · در ${nf(usageOf(f.id))} فرم</div></div>
      ${badge(FTYPE[f.type], FTYPE_CLS[f.type])}
      <button type="button" data-a="edit" data-id="${f.id}">ویرایش این مشخصه</button>
    </div>`).join('') : '';
}
function renderANew() {
  const box = $('#a-new');
  if (!A.newOpen) { box.innerHTML = ''; return; }
  const ef = A.editId ? libField(A.editId) : null;
  box.innerHTML = `
    <div class="newbox">
      ${ef ? `<div class="note" style="margin-bottom:12px">ویرایش مشخصه «${esc(ef.name)}» — این مشخصه در ${nf(usageOf(ef.id))} فرم استفاده می‌شود و تغییر نام، الزام و قانون برای ثبت‌های بعدی در همه‌ی آن فرم‌ها اعمال می‌شود. مقدارهای قبلاً واردشده تغییر نمی‌کنند، اما هنگام ذخیره‌ی بعدی هر رکورد با قانون جدید بررسی می‌شوند. نوع مشخصه قابل تغییر نیست.</div>` : ''}
      <div class="grid">
        <div class="f"><label class="l req">نام مشخصه</label><input id="nf-name" value="${esc(ef ? ef.name : A.newName)}"></div>
        <div class="f"><label class="l req">نوع</label><select id="nf-type"${ef ? ' disabled' : ''}>${toOpts(FTYPE).map(([v, l]) => `<option value="${v}"${ef && ef.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="f"><label class="l">الزام تکمیل</label><select id="nf-req"><option value="0">اختیاری</option><option value="1"${ef && ef.required ? ' selected' : ''}>اجباری</option></select></div>
        <div class="f wide" id="nf-similar"></div>
        <div class="sec" style="margin-top:0">قانون (اختیاری)</div>
        <div class="rules" id="nf-rules" style="grid-column:1/-1">${ruleInputs(ef ? ef.type : 'number', ef ? ef.rule : {})}</div>
        <div class="f wide"><label class="chk"><input type="checkbox" id="nf-cond"${ef && ef.cond && ef.cond.on ? ' checked' : ''}> قاعده بر اساس مقدار سایر مشخصه‌ها</label><span class="hint">قانون بالا حالت عادی است؛ وقتی شرط برقرار باشد، به‌جای آن قانون زیر اعمال می‌شود.</span></div>
        <div class="f wide" id="nf-condbox"></div>
      </div>
      <div class="err" id="nf-err"></div>
      <div class="actions"><span class="sp"></span>
        <button type="button" class="ghost" data-a="newcancel">انصراف</button>
        <button type="button" class="dark" data-a="newsave" style="padding:8px 18px;font-size:13px">${ef ? 'ذخیره تغییرات مشخصه' : 'ثبت مشخصه'}</button>
      </div>
    </div>`;
  renderCondBox(ef ? ef.type : 'number', ef ? ef.cond : null);
  $('#nf-name').focus(); renderASimilar();
}
/* the «if ... then ...» editor of an attribute */
function condIfHTML(depId, op, value) {
  const dep = libField(depId);
  const ops = dep ? COND_BY_TYPE[dep.type] : [];
  const val = !dep || !condNeedsValue(op) ? '' : dep.type === 'select'
    ? `<select id="nf-cval"><option value="">— انتخاب کنید —</option>${((dep.rule || {}).options || []).concat(dep.cond && dep.cond.on ? allOptions(dep) : []).filter((x, i, a) => a.indexOf(x) === i).map(x => `<option${x === value ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`
    : `<input id="nf-cval" value="${esc(value ?? '')}"${dep.type === 'number' || op === 'minLen' || op === 'maxLen' ? ' inputmode="decimal"' : ''}>`;
  return `<div class="f"><label class="l req">نوع شرط</label><select id="nf-cop"${dep ? '' : ' disabled'}>${ops.map(o => `<option value="${o}"${o === op ? ' selected' : ''}>${COND_OPS[o]}</option>`).join('')}</select></div>${val ? `<div class="f"><label class="l req">مقدار</label>${val}</div>` : ''}`;
}
function renderCondBox(type, cond) {
  const box = $('#nf-condbox'); if (!box) return;
  if (!$('#nf-cond').checked) { box.innerHTML = ''; return; }
  const c = cond || {};
  const others = db.fields.filter(f => f.id !== A.editId);
  const depId = c.fieldId && others.some(f => f.id === c.fieldId) ? c.fieldId : '';
  const dep = libField(depId);
  const op = dep ? (COND_BY_TYPE[dep.type].includes(c.op) ? c.op : COND_BY_TYPE[dep.type][0]) : '';
  box.innerHTML = others.length ? `<div class="newbox">
      <div class="selh">اگر</div>
      <div class="grid">
        <div class="f wide"><label class="l req">مشخصهٔ شرط (ابتدا یکی از مشخصه‌های موجود را انتخاب کنید)</label><select id="nf-cdep"><option value="">— انتخاب کنید —</option>${others.map(f => `<option value="${f.id}"${f.id === depId ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
        <div id="nf-cif" style="display:contents">${condIfHTML(depId, op, c.value)}</div>
      </div>
      <div class="selh" style="margin-top:12px">آنگاه این قانون اعمال شود</div>
      <div class="grid"><div class="rules" id="nf-crules" style="grid-column:1/-1">${ruleInputs(type, c.rule || {}, 'c')}</div></div>
    </div>` : '<div class="mut">هنوز مشخصهٔ دیگری برای ساخت شرط وجود ندارد.</div>';
}
function readCond(type) {
  const fieldId = $('#nf-cdep')?.value || '', op = $('#nf-cop')?.value || '';
  if (!fieldId) return { err: 'برای قاعدهٔ شرطی، مشخصهٔ شرط را انتخاب کنید.' };
  const dep = libField(fieldId);
  let value = '';
  if (condNeedsValue(op)) {
    value = ($('#nf-cval')?.value || '').trim();
    if (!value) return { err: 'مقدار شرط را وارد کنید.' };
    if (['gt', 'lt', 'digits', 'minLen', 'maxLen'].includes(op) && isNaN(Number(normDigits(value)))) return { err: 'مقدار شرط باید عدد باشد.' };
    if (dep.type === 'number' && ['eq', 'ne', 'startsWith', 'endsWith'].includes(op)) value = normDigits(value);
  }
  const rr = readRule(type, 'c');
  if (rr.err) return { err: 'قانون شرطی: ' + rr.err };
  return { cond: { on: true, fieldId, op, value, rule: rr.rule } };
}
function readRule(type, p = 'r') {
  const g = id => normDigits($('#' + id)?.value || '').trim();
  const isInt = v => /^\d+$/.test(v), isNum = v => v !== '' && !isNaN(Number(v));
  let rule = {};
  if (type === 'number') {
    const digits = g(p + '-digits'), startsWith = g(p + '-start'), endsWith = g(p + '-end'), min = g(p + '-min'), max = g(p + '-max');
    if (digits && (!isInt(digits) || +digits < 1)) return { err: 'تعداد رقم باید عددی صحیح و بزرگ‌تر از صفر باشد.' };
    if (startsWith && !isInt(startsWith)) return { err: '«شروع با» باید فقط رقم باشد.' };
    if (endsWith && !isInt(endsWith)) return { err: '«پایان با» باید فقط رقم باشد.' };
    if ((min && !isNum(min)) || (max && !isNum(max))) return { err: 'ابتدا و انتهای بازه باید عدد باشند.' };
    if (min && max && +min > +max) return { err: 'ابتدای بازه نمی‌تواند از انتهای آن بزرگ‌تر باشد.' };
    if (digits && startsWith && startsWith.length > +digits) return { err: '«شروع با» بلندتر از تعداد رقم است.' };
    if (digits && endsWith && endsWith.length > +digits) return { err: '«پایان با» بلندتر از تعداد رقم است.' };
    rule = { digits: digits ? +digits : '', startsWith, endsWith, min: min ? +min : '', max: max ? +max : '' };
  } else if (type === 'string') {
    const minLen = g(p + '-minlen'), maxLen = g(p + '-maxlen');
    if ((minLen && !isInt(minLen)) || (maxLen && !isInt(maxLen))) return { err: 'تعداد کاراکتر باید عددی صحیح باشد.' };
    if (minLen && maxLen && +minLen > +maxLen) return { err: 'حداقل کاراکتر نمی‌تواند از حداکثر بیشتر باشد.' };
    rule = { minLen: minLen ? +minLen : '', maxLen: maxLen ? +maxLen : '' };
  } else {
    const options = [...new Set($('#' + p + '-opts').value.split('\n').map(s => s.trim()).filter(Boolean))];
    if (options.length < 2) return { err: 'حداقل دو مقدار قابل قبول وارد کنید.' };
    rule = { options };
  }
  return { rule };
}
function readNewField() {
  const name = $('#nf-name').value.trim(), type = A.editId ? libField(A.editId).type : $('#nf-type').value;
  if (!name) return { err: 'نام مشخصه الزامی است.' };
  if (db.fields.some(f => f.id !== A.editId && f.name.trim() === name)) return { err: 'مشخصه‌ای با این نام وجود دارد؛ همان را ویرایش کنید.' };
  const rr = readRule(type, 'r'); if (rr.err) return rr;
  const rule = rr.rule;
  let cond = null;
  if ($('#nf-cond')?.checked) {
    const c = readCond(type);
    if (c.err) return c;
    cond = c.cond;
  }
  return { field: { id: A.editId || uid(), name, type, rule, cond, required: $('#nf-req').value === '1' } };
}


$('#abody').addEventListener('input', e => {
  if (e.target.id === 'a-search') { A.q = e.target.value; renderAList(); }
  else if (e.target.id === 'nf-name') { A.newName = e.target.value; renderASimilar(); }
});
$('#abody').addEventListener('change', e => {
  const t = () => A.editId ? libField(A.editId).type : $('#nf-type').value;
  if (e.target.id === 'nf-type') { $('#nf-rules').innerHTML = ruleInputs(e.target.value); renderCondBox(e.target.value, null); }
  else if (e.target.id === 'nf-cond') renderCondBox(t(), A.editId ? libField(A.editId).cond : null);
  else if (e.target.id === 'nf-cdep') {
    const dep = libField(e.target.value);
    $('#nf-cif').innerHTML = condIfHTML(e.target.value, dep ? COND_BY_TYPE[dep.type][0] : '', '');
  }
  else if (e.target.id === 'nf-cop') $('#nf-cif').innerHTML = condIfHTML($('#nf-cdep').value, e.target.value, '');
});
$('#abody').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const a = b.dataset.a;
  if (a === 'close') $('#adlg').close();
  else if (a === 'edit') { A.newOpen = true; A.editId = b.dataset.id; renderANew(); $('#a-new').scrollIntoView({ block: 'nearest' }); }
  else if (a === 'newtoggle') { A.editId = null; A.newOpen = true; A.newName = ''; renderANew(); $('#a-new').scrollIntoView({ block: 'nearest' }); }
  else if (a === 'newcancel') { A.newOpen = false; A.editId = null; renderANew(); }
  else if (a === 'newsave') {
    const r = readNewField();
    if (r.err) return ($('#nf-err').textContent = r.err);
    if (A.editId) Object.assign(libField(A.editId), r.field); else db.fields.push(r.field);
    if (!save()) return;
    toast(A.editId ? 'مشخصه به‌روزرسانی شد.' : 'مشخصه ثبت شد.');
    A.newOpen = false; A.editId = null;
    renderANew(); renderAList();
    if (typeof render === 'function') render();
  }
});

/* ---------- information-form tabs inside the person / company / proposal dialogs ---------- */
const TAB_COLLS = ['people', 'teams', 'proposals'];
let FT = null; // { fids:[formId], fd:{formId:{fieldId:value}}, active }
const normTxt = s => normDigits(String(s ?? '')).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200e\u200f]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

/* returns an error message for a value that breaks the field's rule ('' when valid or empty) */
function checkValue(f, raw, getVal) {
  const r = effRule(f, getVal), v = String(raw ?? '').trim();
  if (!v) return '';
  if (f.type === 'number') {
    const s = normDigits(v);
    if (has(r.digits) || has(r.startsWith) || has(r.endsWith)) { if (!/^\d+$/.test(s)) return 'فقط رقم مجاز است.'; }
    else if (!/^-?\d+(\.\d+)?$/.test(s)) return 'باید عدد باشد.';
    if (has(r.digits) && s.length !== +r.digits) return `باید دقیقاً ${nf(r.digits)} رقم باشد.`;
    if (has(r.startsWith) && !s.startsWith(r.startsWith)) return `باید با «${r.startsWith}» شروع شود.`;
    if (has(r.endsWith) && !s.endsWith(r.endsWith)) return `باید با «${r.endsWith}» پایان یابد.`;
    if (has(r.min) && Number(s) < r.min) return `نباید کمتر از ${nf(r.min)} باشد.`;
    if (has(r.max) && Number(s) > r.max) return `نباید بیشتر از ${nf(r.max)} باشد.`;
  } else if (f.type === 'string') {
    if (has(r.minLen) && v.length < r.minLen) return `حداقل ${nf(r.minLen)} کاراکتر لازم است.`;
    if (has(r.maxLen) && v.length > r.maxLen) return `حداکثر ${nf(r.maxLen)} کاراکتر مجاز است.`;
  } else if (!(r.options || []).includes(v)) return 'مقدار باید یکی از گزینه‌های فهرست باشد.';
  return '';
}

/* A field that is also asked as a base field (e.g. «کد ملی» of a person), or that appears in several selected forms,
   is filled in only once: in the base tab, otherwise in the first selected form that contains it. */
const BASE_ALIAS = {
  people: { 'نام و نام خانوادگی': 'name', 'نام': 'name', 'کد ملی': 'nationalCode', 'مقطع تحصیلی': 'education', 'نوع شخص': 'personTypes', 'حوزه فعالیت': 'activities', 'شماره همراه': 'mobile', 'ایمیل': 'email' },
  teams: { 'شناسه ملی': 'nationalId', 'شناسه ملی شرکت': 'nationalId', 'شماره همراه': 'mobile', 'شماره همراه شرکت': 'mobile', 'شماره همراه شرکت (رابط)': 'mobile', 'ایمیل': 'email', 'حوزه فعالیت': 'activities' },
  proposals: { 'کد ملی مسئول تیم': 'nationalCode', 'کد ملی شخص': 'nationalCode', 'کد ملی': 'nationalCode', 'شناسه ملی': 'nationalCode', 'شناسه ملی شرکت': 'nationalCode', 'کد/شناسه ملی': 'nationalCode' },
};
function baseKeyOf(f) {
  const m = BASE_ALIAS[editing?.coll] || {};
  const k = Object.keys(m).find(x => normTxt(x) === normTxt(f.name));
  return k ? m[k] : null;
}
const ownerOf = f => { const k = baseKeyOf(f); return k ? { base: k } : { form: FT.fids.find(id => { const fm = get('forms', id); return !fm.repeat && fm.fieldIds.includes(f.id); }) }; };
/* multi-row forms keep every field in their own rows; other forms fill a shared field once */
const ownedFields = form => form.repeat ? formFields(form) : formFields(form).filter(f => ownerOf(f).form === form.id);
const ftVal = f => FT.fd[f.id] ?? '';
/* current value of any attribute of the record being edited (base tab or any selected form) / of one row of a multi-row form */
const ftGet = id => { const f = libField(id); if (!f) return ''; const k = baseKeyOf(f); return k ? baseValueOf(k) : (FT.fd[id] ?? ''); };
const rowGet = row => id => row[id] !== undefined ? row[id] : ftGet(id);
function refreshFtErrors() {
  document.querySelectorAll('[data-e]').forEach(er => { const f = libField(er.dataset.e); if (f) er.textContent = checkValue(f, ftVal(f), ftGet); });
  document.querySelectorAll('[data-re]').forEach(er => {
    const [i, id] = er.dataset.re.split(':'), f = libField(id), row = (FT.rows[FT.active] || [])[+i];
    if (f && row) er.textContent = checkValue(f, row[id] ?? '', rowGet(row));
  });
}
const ftProgress = id => { const fs = ownedFields(get('forms', id)); return [fs.filter(f => String(ftVal(f)).trim()).length, fs.length]; };
const baseValueOf = key => {
  const els = [...document.querySelectorAll(`#fields [name="${key}"]`)];
  if (els.length && els[0].type === 'checkbox') return els.filter(e => e.checked).map(e => e.parentElement.textContent.trim()).join('، ');
  return els[0] ? els[0].value : '';
};

function initFormTabs(coll, rec) {
  $('#fields').style.display = '';
  if (!TAB_COLLS.includes(coll)) { FT = null; $('#ftabs').innerHTML = ''; return; }
  const fd = { ...(rec.fieldData || {}) };
  if (!rec.fieldData) Object.values(rec.formData || {}).forEach(o => Object.entries(o).forEach(([k, v]) => { if (!(k in fd)) fd[k] = v; })); // older records
  FT = { fids: (rec.formIds || []).filter(id => get('forms', id) && formFor(get('forms', id), coll)), fd, rows: JSON.parse(JSON.stringify(rec.formRows || {})), view: 'base', active: '' };
  renderFT();
}
function showBaseTab() { if (FT && FT.view !== 'base') { FT.view = 'base'; renderFT(); } }

/* main tabs: «اطلاعات پایه» (the fixed fields) and «اطلاعات تکمیلی» (pick forms; one sub-tab per chosen form) */
function renderFT() {
  const mine = db.forms.filter(f => formFor(f, editing.coll)), avail = mine.filter(f => !FT.fids.includes(f.id));
  const base = FT.view === 'base';
  if (!FT.fids.includes(FT.active)) FT.active = FT.fids[0] || '';
  $('#ftabs').innerHTML = `
    <div class="tabs big">
      <button type="button" class="tab big${base ? ' on' : ''}" data-t="view" data-id="base">اطلاعات پایه</button>
      <button type="button" class="tab big${base ? '' : ' on'}" data-t="view" data-id="extra">اطلاعات تکمیلی <span class="cnt">${FT.fids.length ? '(' + nf(FT.fids.length) + ' فرم)' : ''}</span></button>
    </div>
    ${base ? '' : `<div class="ft-extra">
      ${!mine.length ? '<div class="note">هنوز فرمی برای این بخش تعریف نشده است. از منوی «فرم‌های دریافت اطلاعات» فرم بسازید.</div>'
        : `<select id="ft-pick" class="ft-pick2"${avail.length ? '' : ' disabled'}><option value="">${avail.length ? '+ افزودن فرم دریافت اطلاعات...' : 'همه‌ی فرم‌های این بخش اضافه شده‌اند'}</option>${avail.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>`}
      ${FT.fids.length ? `<div class="tabs sub">${FT.fids.map(id => `<button type="button" class="tab${id === FT.active ? ' on' : ''}" data-t="tab" data-id="${id}">${esc(get('forms', id).name)} <span class="cnt" data-cnt="${id}"></span><span class="x" data-t="rm" data-id="${id}" title="حذف این فرم">×</span></button>`).join('')}</div>` : (mine.length ? '<div class="mut" style="margin-top:10px">هنوز فرمی انتخاب نشده است.</div>' : '')}
    </div>`}
    <div id="ft-body"></div>`;
  $('#fields').style.display = base ? '' : 'none';
  renderFTBody(); updateCounts();
}
function renderFTBody() {
  const body = $('#ft-body'), base = FT.view === 'base', form = base ? null : get('forms', FT.active);
  const tools = `
    <div class="ft-tools">
      <button type="button" class="ghost sm" data-t="xl">بارگذاری اکسل</button>
      <button type="button" class="ghost sm" data-t="tpl">دانلود قالب اکسل</button>
    </div>`;
  if (!form) { body.innerHTML = base ? tools : ''; return; }
  if (form.repeat) { body.innerHTML = tools + repeatHTML(form); return; }
  body.innerHTML = tools + `
    <div class="grid">${formFields(form).map(f => {
      const o = ownerOf(f), lab = `<label class="l${f.required ? ' req' : ''}">${esc(f.name)}</label>`;
      if (o.form !== form.id) {                                      // asked elsewhere: read-only here
        const where = o.base ? 'در «اطلاعات پایه» درخواست شده است' : `در فرم «${esc(get('forms', o.form).name)}» درخواست شده است`;
        const val = o.base ? baseValueOf(o.base) : ftVal(f);
        return `<div class="f">${lab}<input class="dim" disabled value="${esc(val)}" placeholder="مقدار فعلی: هنوز وارد نشده"><span class="hint">این مشخصه ${where}.</span></div>`;
      }
      const v = ftVal(f);
      const inp = f.type === 'select'
        ? `<select data-fid="${f.id}"><option value="">—</option>${allOptions(f).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}${v && !allOptions(f).includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`
        : `<input data-fid="${f.id}" value="${esc(v)}"${f.type === 'number' ? ' inputmode="decimal" dir="ltr" style="text-align:right"' : ''}>`;
      return `<div class="f">${lab}${inp}<span class="hint">${esc(ruleText(f))}</span><span class="ferr" data-e="${f.id}">${esc(checkValue(f, v, ftGet))}</span></div>`;
    }).join('')}</div>`;
}
/* multi-row forms (e.g. company members): one row of fields per item */
function rowInput(f, row, i) {
  const v = row[f.id] ?? '', lab = `<label class="l${f.required ? ' req' : ''}">${esc(f.name)}</label>`;
  const inp = f.type === 'select'
    ? `<select data-rf="${f.id}" data-ri="${i}"><option value="">—</option>${allOptions(f).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}${v && !allOptions(f).includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`
    : `<input data-rf="${f.id}" data-ri="${i}" value="${esc(v)}"${f.type === 'number' ? ' inputmode="decimal" dir="ltr" style="text-align:right"' : ''}>`;
  return `<div class="f">${lab}${inp}<span class="hint">${esc(ruleText(f))}</span><span class="ferr" data-re="${i}:${f.id}">${esc(checkValue(f, v, rowGet(row)))}</span></div>`;
}
function repeatHTML(form) {
  const rows = FT.rows[form.id] || [], fs = formFields(form);
  return `<div class="hint" style="margin:4px 0 10px">هر ردیف یک مورد است (مثلاً یک عضو). ردیف‌ها را اضافه یا حذف کنید؛ برای ثبت گروهی از اکسل استفاده کنید.</div>`
    + (rows.length ? rows.map((row, i) => `<div class="rrow"><div class="rhead"><b>ردیف ${nf(i + 1)}</b><button type="button" class="mini" data-t="rowdel" data-i="${i}">حذف ردیف</button></div><div class="grid">${fs.map(f => rowInput(f, row, i)).join('')}</div></div>`).join('') : '<div class="mut" style="margin-bottom:10px">هنوز ردیفی ثبت نشده است.</div>')
    + `<button type="button" class="ghost" data-t="rowadd">+ افزودن ردیف</button>`;
}
function updateCounts() {
  FT.fids.forEach(id => {
    const c = document.querySelector(`[data-cnt="${id}"]`); if (!c) return;
    const fm = get('forms', id);
    if (fm.repeat) { const n = (FT.rows[id] || []).length; c.textContent = n ? `${nf(n)} ردیف` : ''; return; }
    const [a, b] = ftProgress(id); c.textContent = b ? `${nf(a)}/${nf(b)}` : '';
  });
}
const setFTValue = (f, v) => { FT.fd[f.id] = v; };

/* returns null (no tabs here), {err}, or {formIds, fieldData} */
function collectForms() {
  if (!FT) return null;
  const data = {}, formRows = {};
  for (const id of FT.fids) {
    const form = get('forms', id);
    if (form.repeat) {
      const out = [], seenKeys = new Map();
      for (const [ri, row] of (FT.rows[id] || []).entries()) {
        const fs = formFields(form);
        if (!fs.some(f => String(row[f.id] ?? '').trim())) continue;               // empty rows are dropped
        const clean = {};
        for (const f of fs) {
          const v = String(row[f.id] ?? '').trim();
          const e = !v && f.required ? 'الزامی است.' : checkValue(f, v, rowGet(row));
          if (e) { FT.view = 'extra'; FT.active = id; renderFT(); return { err: `فرم «${form.name}» ← ردیف ${nf(ri + 1)} ← «${f.name}»: ${e}` }; }
          if (v) clean[f.id] = f.type === 'number' ? normDigits(v) : v;
        }
        if (form.rowKey && clean[form.rowKey] != null) {                                // the same item twice in one record
          const k = normDigits(String(clean[form.rowKey])), prev = seenKeys.get(k);
          if (prev) { FT.view = 'extra'; FT.active = id; renderFT(); return { err: `فرم «${form.name}» ← ردیف ${nf(ri + 1)}: مقدار «${libField(form.rowKey).name}» تکراری است (ردیف ${nf(prev)} همین مقدار را دارد).` }; }
          seenKeys.set(k, ri + 1);
        }
        out.push(clean);
      }
      formRows[id] = out; continue;
    }
    for (const f of ownedFields(form)) {
      const v = String(ftVal(f)).trim();
      const e = !v && f.required ? 'الزامی است.' : checkValue(f, v, ftGet);
      if (e) { FT.view = 'extra'; FT.active = id; renderFT(); return { err: `فرم «${form.name}» ← «${f.name}»: ${e}` }; }
      if (v) data[f.id] = f.type === 'number' ? normDigits(v) : v;
    }
  }
  return { formIds: [...FT.fids], fieldData: data, formRows };
}
/* ---------- Excel / CSV import and template ---------- */
function parseCSV(t) {
  t = t.replace(/^\uFEFF/, '');
  const first = t.split(/\r?\n/)[0], d = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === d) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

$('#ftabs').addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b || !FT) return;
  const t = b.dataset.t, id = b.dataset.id;
  if (t === 'view') { FT.view = id; renderFT(); }
  else if (t === 'tab') { FT.active = id; renderFT(); }
  else if (t === 'rowadd') { (FT.rows[FT.active] = FT.rows[FT.active] || []).push({}); renderFTBody(); updateCounts(); }
  else if (t === 'rowdel') { FT.rows[FT.active].splice(+b.dataset.i, 1); renderFTBody(); updateCounts(); }
  else if (t === 'rm' && get('forms', id).repeat) {
    const n = (FT.rows[id] || []).length;
    if (n && !confirm(`فرم «${get('forms', id).name}» از این مورد حذف شود؟ ${nf(n)} ردیف واردشده از بین می‌رود.`)) return;
    delete FT.rows[id]; FT.fids = FT.fids.filter(x => x !== id); renderFT();
  }
  else if (t === 'rm') {
    const rest = FT.fids.filter(x => x !== id), only = formFields(get('forms', id)).filter(f => !baseKeyOf(f) && !rest.some(x => get('forms', x).fieldIds.includes(f.id)));
    const filled = only.filter(f => String(ftVal(f)).trim()).length;
    if (filled && !confirm(`فرم «${get('forms', id).name}» از این مورد حذف شود؟ ${nf(filled)} مقدار واردشده از بین می‌رود.`)) return;
    only.forEach(f => delete FT.fd[f.id]); FT.fids = rest;
    renderFT();
  }
  else if (t === 'xl') openBulk();
  else if (t === 'tpl') downloadBulkTemplate();
});
$('#ftabs').addEventListener('change', e => {
  if (e.target.id === 'ft-pick' && e.target.value) { FT.fids.push(e.target.value); FT.active = e.target.value; FT.view = 'extra'; renderFT(); }
});
$('#ftabs').addEventListener('input', e => {
  const el = e.target; if (!FT) return;
  if (el.dataset.rf) {                                              // a cell of a multi-row form
    const f = libField(el.dataset.rf), i = +el.dataset.ri;
    FT.rows[FT.active][i][f.id] = el.value;
    refreshFtErrors();
    return;
  }
  if (!el.dataset.fid) return;
  const f = libField(el.dataset.fid);
  setFTValue(f, el.value);
  refreshFtErrors();
  updateCounts();
});
