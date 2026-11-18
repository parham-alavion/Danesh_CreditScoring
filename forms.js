'use strict';
/* "فرم‌های دریافت اطلاعات": reusable field library (db.fields) + forms made of those fields (db.forms). */

const FTYPE = { number: 'عدد', string: 'رشته', select: 'انتخابی (لیست کشویی)' };
const FTARGET = { people: 'اشخاص', teams: 'شرکت (تیم)', proposals: 'پروپوزال (پروژه)' };
const formFor = (f, coll) => !f.target || f.target === coll;   // forms without a section (older ones) show everywhere
const FTYPE_CLS = { number: 'p-blue', string: '', select: 'p-dark' };
const has = v => v !== '' && v != null;
const today = () => new Date().toISOString().slice(0, 10);
const libField = id => db.fields.find(f => f.id === id);
const formFields = f => f.fieldIds.map(libField).filter(Boolean);
const usageOf = id => db.forms.filter(f => f.fieldIds.includes(id)).length;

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
  return p.length ? p.join(' · ') : 'بدون قانون';
}

CFG.forms = {
  title: 'فرم‌های دریافت اطلاعات',
  sub: 'فرم‌های گردآوری اطلاعات را بسازید؛ فیلدهای ثبت‌شده را می‌توان در فرم‌های دیگر دوباره استفاده کرد.',
  coll: 'forms', single: 'فرم', canAdd: 1,
  open: rec => openBuilder(rec),
  rows: () => db.forms,
  cols: [
    ['عنوان فرم', f => esc(f.name) + (f.repeat ? ' ' + badge('چندردیفی', 'p-dark') : '')],
    ['مربوط به', f => f.target ? badge(FTARGET[f.target], 'p-blue') : dash, f => f.target || ''],
    ['توضیحات', f => orNone(f.desc)],
    ['فیلدها', f => `${nf(f.fieldIds.length)} فیلد<small class="sm">${formFields(f).map(x => esc(x.name)).join('، ')}</small>`, f => f.fieldIds.length],
    ['آخرین تغییر', f => fdate(f.updatedAt), f => f.updatedAt || ''],
  ],
  search: f => [f.name, f.desc, FTARGET[f.target], ...formFields(f).map(x => x.name)],
};

/* ---------- builder dialog ---------- */
let B = null; // { rec, isNew, draft:{name,desc,fieldIds}, newOpen, newName }

function openBuilder(rec) {
  B = { rec, isNew: !rec, newOpen: false, newName: '',
    draft: rec ? { name: rec.name, target: rec.target || '', repeat: !!rec.repeat, rowKey: rec.rowKey || '', desc: rec.desc || '', fieldIds: [...rec.fieldIds] } : { name: '', target: '', repeat: false, rowKey: '', desc: '', fieldIds: [] } };
  $('#bbody').innerHTML = `
    <h2>${B.isNew ? 'ایجاد فرم جدید' : 'ویرایش فرم'}</h2>
    <div class="grid">
      <div class="f wide"><label class="l req">عنوان فرم</label><input id="b-name" value="${esc(B.draft.name)}"></div>
      <div class="f wide"><label class="l req">مربوط به</label><select id="b-target"><option value="">— انتخاب کنید —</option>${toOpts(FTARGET).map(([v, l]) => `<option value="${v}"${B.draft.target === v ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="hint">فرم فقط در دیالوگ ثبت همین بخش قابل انتخاب و تکمیل است.</span></div>
      <div class="f wide"><label class="chk"><input type="checkbox" id="b-repeat"${B.draft.repeat ? ' checked' : ''}> چند ردیف برای هر مورد (مثل اعضای تیم: هر عضو یک ردیف)</label><span class="hint">در اکسل می‌توان برای یک شناسه چند سطر آورد و در دیالوگ ردیف‌ها را اضافه یا حذف کرد.</span></div>
      <div class="f wide" id="b-rowkey"></div>
      <div class="f wide"><label class="l">توضیحات</label><input id="b-desc" value="${esc(B.draft.desc)}"></div>
      <div class="sec">فیلدهای فرم <span class="mut" id="b-count"></span></div>
      <div class="f wide" id="b-list"></div>
      <div class="sec">افزودن فیلد به فرم</div>
      <div class="f wide"><input id="b-search" type="search" placeholder="جستجو بین فیلدهای ثبت‌شده..."></div>
      <div class="f wide results" id="b-results"></div>
      <div class="f wide"><button type="button" class="ghost" data-b="newtoggle">+ تعریف فیلد جدید</button></div>
      <div class="f wide" id="b-new"></div>
    </div>
    <div class="err" id="b-err"></div>
    <div class="actions">
      <button type="button" class="ghost danger" data-b="delform" style="${B.isNew ? 'display:none' : ''}">حذف فرم</button>
      <span class="sp"></span>
      <button type="button" class="ghost" data-b="close">انصراف</button>
      <button type="button" class="dark" data-b="saveform">ذخیره</button>
    </div>`;
  renderBList(); renderBResults(); renderBNew();
  $('#bdlg').showModal();
}

function renderBList() {
  const fs = B.draft.fieldIds.map(libField).filter(Boolean);
  $('#b-count').textContent = `(${nf(fs.length)})`;
  $('#b-list').innerHTML = fs.length ? fs.map((f, i) => `
    <div class="frow">
      <span class="mut">${nf(i + 1)}</span>
      <div class="grow"><div class="nm">${esc(f.name)}</div><div class="rt">${esc(ruleText(f))}</div></div>
      ${f.required ? badge("اجباری", "p-warn") : ""}${badge(FTYPE[f.type], FTYPE_CLS[f.type])}
      <button type="button" data-b="editfield" data-id="${f.id}" title="ویرایش فیلد">ویرایش</button>
      <button type="button" data-b="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="بالا">↑</button>
      <button type="button" data-b="down" data-i="${i}" ${i === fs.length - 1 ? 'disabled' : ''} title="پایین">↓</button>
      <button type="button" data-b="rm" data-i="${i}" title="حذف از فرم">×</button>
    </div>`).join('') : '<div class="mut">هنوز فیلدی به این فرم اضافه نشده است.</div>';
  renderBRowKey();
}

/* which field identifies a row of a multi-row form (e.g. the member's national code) */
function renderBRowKey() {
  const box = $('#b-rowkey'); if (!box) return;
  if (!B.draft.repeat) { box.innerHTML = ''; B.draft.rowKey = ''; return; }
  const fs = B.draft.fieldIds.map(libField).filter(Boolean);
  if (B.draft.rowKey && !fs.some(f => f.id === B.draft.rowKey)) B.draft.rowKey = '';
  box.innerHTML = `<label class="l">فیلد شناسه‌ی هر ردیف (مثلاً کد ملی عضو)</label><select id="b-rowkey-sel"><option value="">— بدون شناسه: ردیف‌های فایل جایگزین ردیف‌های قبلی می‌شوند —</option>${fs.map(f => `<option value="${f.id}"${B.draft.rowKey === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select><span class="hint">با این فیلد، ردیف تکراری برای یک مورد پذیرفته نمی‌شود و بارگذاری اکسل، ردیف‌های موجود را با همین فیلد پیدا و به‌روز می‌کند (به‌جای جایگزینی همه‌ی ردیف‌ها).</span>`;
}
function renderBResults() {
  const q = ($('#b-search')?.value || '').trim().toLowerCase();
  const list = db.fields.filter(f => !B.draft.fieldIds.includes(f.id) && (!q || f.name.toLowerCase().includes(q)));
  $('#b-results').innerHTML = list.length ? list.map(f => `
    <div class="frow">
      <div class="grow"><div class="nm">${esc(f.name)}</div><div class="rt">${esc(ruleText(f))} · در ${nf(usageOf(f.id))} فرم</div></div>
      ${f.required ? badge("اجباری", "p-warn") : ""}${badge(FTYPE[f.type], FTYPE_CLS[f.type])}
      <button type="button" data-b="editfield" data-id="${f.id}">ویرایش</button>
      <button type="button" data-b="add" data-id="${f.id}">افزودن</button>
    </div>`).join('')
    : `<div class="mut">${q ? 'فیلدی با این نام ثبت نشده است.' : 'فیلد دیگری برای افزودن وجود ندارد.'}
        ${q ? `<button type="button" class="mini" data-b="newtoggle" data-name="${esc($('#b-search').value.trim())}">تعریف فیلد «${esc($('#b-search').value.trim())}»</button>` : ''}</div>`;
}

function ruleInputs(type, r = {}) {
  const v = k => esc(r[k] ?? '');
  if (type === 'number') return `
    <div class="f"><label class="l">تعداد رقم</label><input id="r-digits" inputmode="numeric" value="${v('digits')}"></div>
    <div class="f"><label class="l">شروع با</label><input id="r-start" inputmode="numeric" dir="ltr" style="text-align:right" value="${v('startsWith')}"></div>
    <div class="f"><label class="l">پایان با</label><input id="r-end" inputmode="numeric" dir="ltr" style="text-align:right" value="${v('endsWith')}"></div>
    <div class="f"><label class="l">بازه: از</label><input id="r-min" inputmode="decimal" value="${v('min')}"></div>
    <div class="f"><label class="l">بازه: تا</label><input id="r-max" inputmode="decimal" value="${v('max')}"></div>`;
  if (type === 'string') return `
    <div class="f"><label class="l">حداقل تعداد کاراکتر</label><input id="r-minlen" inputmode="numeric" value="${v('minLen')}"></div>
    <div class="f"><label class="l">حداکثر تعداد کاراکتر</label><input id="r-maxlen" inputmode="numeric" value="${v('maxLen')}"></div>`;
  return `<div class="f wide"><label class="l req">مقادیر قابل قبول</label><textarea id="r-opts" rows="4" placeholder="هر گزینه در یک خط">${esc((r.options || []).join('\n'))}</textarea><span class="hint">حداقل دو گزینه</span></div>`;
}
function renderBNew() {
  const box = $('#b-new');
  if (!B.newOpen) { box.innerHTML = ''; return; }
  const ef = B.editId ? libField(B.editId) : null;
  box.innerHTML = `
    <div class="newbox">
      ${ef ? `<div class="note" style="margin-bottom:12px">ویرایش فیلد «${esc(ef.name)}» — این فیلد در ${nf(usageOf(ef.id))} فرم استفاده می‌شود و تغییر نام، الزام و قانون برای ثبت‌های بعدی در همه‌ی آن فرم‌ها اعمال می‌شود. مقدارهای قبلاً واردشده تغییر نمی‌کنند، اما هنگام ذخیره‌ی بعدی هر رکورد با قانون جدید بررسی می‌شوند. نوع فیلد قابل تغییر نیست.</div>` : ''}
      <div class="grid">
        <div class="f"><label class="l req">نام فیلد</label><input id="nf-name" value="${esc(ef ? ef.name : B.newName)}"></div>
        <div class="f"><label class="l req">نوع</label><select id="nf-type"${ef ? ' disabled' : ''}>${toOpts(FTYPE).map(([v, l]) => `<option value="${v}"${ef && ef.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="f"><label class="l">الزام تکمیل</label><select id="nf-req"><option value="0">اختیاری</option><option value="1"${ef && ef.required ? ' selected' : ''}>اجباری</option></select></div>
        <div class="sec" style="margin-top:0">قانون (اختیاری)</div>
        <div class="rules" id="nf-rules" style="grid-column:1/-1">${ruleInputs(ef ? ef.type : 'number', ef ? ef.rule : {})}</div>
      </div>
      <div class="err" id="nf-err"></div>
      <div class="actions"><span class="sp"></span>
        <button type="button" class="ghost" data-b="newcancel">انصراف</button>
        <button type="button" class="dark" data-b="newsave" style="padding:8px 18px;font-size:13px">${ef ? 'ذخیره تغییرات فیلد' : 'ثبت و افزودن به فرم'}</button>
      </div>
    </div>`;
  $('#nf-name').focus();
}
function readNewField() {
  const name = $('#nf-name').value.trim(), type = B.editId ? libField(B.editId).type : $('#nf-type').value;
  if (!name) return { err: 'نام فیلد الزامی است.' };
  if (db.fields.some(f => f.id !== B.editId && f.name.trim() === name)) return { err: 'فیلدی با این نام وجود دارد؛ آن را از بخش جستجو انتخاب کنید.' };
  const g = id => normDigits($('#' + id)?.value || '').trim();
  const isInt = v => /^\d+$/.test(v), isNum = v => v !== '' && !isNaN(Number(v));
  let rule = {};
  if (type === 'number') {
    const digits = g('r-digits'), startsWith = g('r-start'), endsWith = g('r-end'), min = g('r-min'), max = g('r-max');
    if (digits && (!isInt(digits) || +digits < 1)) return { err: 'تعداد رقم باید عددی صحیح و بزرگ‌تر از صفر باشد.' };
    if (startsWith && !isInt(startsWith)) return { err: '«شروع با» باید فقط رقم باشد.' };
    if (endsWith && !isInt(endsWith)) return { err: '«پایان با» باید فقط رقم باشد.' };
    if ((min && !isNum(min)) || (max && !isNum(max))) return { err: 'ابتدا و انتهای بازه باید عدد باشند.' };
    if (min && max && +min > +max) return { err: 'ابتدای بازه نمی‌تواند از انتهای آن بزرگ‌تر باشد.' };
    if (digits && startsWith && startsWith.length > +digits) return { err: '«شروع با» بلندتر از تعداد رقم است.' };
    if (digits && endsWith && endsWith.length > +digits) return { err: '«پایان با» بلندتر از تعداد رقم است.' };
    rule = { digits: digits ? +digits : '', startsWith, endsWith, min: min ? +min : '', max: max ? +max : '' };
  } else if (type === 'string') {
    const minLen = g('r-minlen'), maxLen = g('r-maxlen');
    if ((minLen && !isInt(minLen)) || (maxLen && !isInt(maxLen))) return { err: 'تعداد کاراکتر باید عددی صحیح باشد.' };
    if (minLen && maxLen && +minLen > +maxLen) return { err: 'حداقل کاراکتر نمی‌تواند از حداکثر بیشتر باشد.' };
    rule = { minLen: minLen ? +minLen : '', maxLen: maxLen ? +maxLen : '' };
  } else {
    const options = [...new Set($('#r-opts').value.split('\n').map(s => s.trim()).filter(Boolean))];
    if (options.length < 2) return { err: 'حداقل دو مقدار قابل قبول وارد کنید.' };
    rule = { options };
  }
  return { field: { id: B.editId || uid(), name, type, rule, required: $('#nf-req').value === '1' } };
}

$('#bbody').addEventListener('input', e => {
  if (e.target.id === 'b-name') B.draft.name = e.target.value;
  else if (e.target.id === 'b-desc') B.draft.desc = e.target.value;
  else if (e.target.id === 'b-target') B.draft.target = e.target.value;
  else if (e.target.id === 'b-repeat') { B.draft.repeat = e.target.checked; renderBRowKey(); }
  else if (e.target.id === 'b-rowkey-sel') B.draft.rowKey = e.target.value;
  else if (e.target.id === 'b-search') renderBResults();
});
$('#bbody').addEventListener('change', e => {
  if (e.target.id === 'nf-type') $('#nf-rules').innerHTML = ruleInputs(e.target.value);
});
$('#bbody').addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
  const a = b.dataset.b, i = +b.dataset.i, ids = B.draft.fieldIds;
  if (a === 'close') $('#bdlg').close();
  else if (a === 'add') { ids.push(b.dataset.id); renderBList(); renderBResults(); }
  else if (a === 'rm') { ids.splice(i, 1); renderBList(); renderBResults(); }
  else if (a === 'up') { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; renderBList(); }
  else if (a === 'down') { [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; renderBList(); }
  else if (a === 'editfield') { B.newOpen = true; B.editId = b.dataset.id; renderBNew(); $('#b-new').scrollIntoView({ block: 'nearest' }); }
  else if (a === 'newtoggle') { B.editId = null; B.newOpen = true; B.newName = b.dataset.name || ''; renderBNew(); $('#b-new').scrollIntoView({ block: 'nearest' }); }
  else if (a === 'newcancel') { B.newOpen = false; B.editId = null; renderBNew(); }
  else if (a === 'newsave') {
    const r = readNewField();
    if (r.err) return ($('#nf-err').textContent = r.err);
    if (B.editId) Object.assign(libField(B.editId), r.field); else { db.fields.push(r.field); ids.push(r.field.id); }
    if (!save()) return;
    if (B.editId) toast('فیلد به‌روزرسانی شد.');
    B.newOpen = false; B.editId = null; $('#b-search').value = '';
    renderBNew(); renderBList(); renderBResults();
  }
  else if (a === 'saveform') {
    const name = B.draft.name.trim();
    if (!name) return ($('#b-err').textContent = 'عنوان فرم الزامی است.');
    if (!B.draft.target) return ($('#b-err').textContent = 'مشخص کنید فرم مربوط به اشخاص، شرکت یا پروپوزال است.');
    if (!ids.length) return ($('#b-err').textContent = 'حداقل یک فیلد به فرم اضافه کنید.');
    const rec = { ...(B.rec || { id: uid() }), name, target: B.draft.target, repeat: !!B.draft.repeat, rowKey: B.draft.repeat ? B.draft.rowKey : '', desc: B.draft.desc.trim(), fieldIds: [...ids], updatedAt: today() };
    if (B.isNew) db.forms.push(rec); else db.forms[db.forms.findIndex(x => x.id === rec.id)] = rec;
    if (save()) { $('#bdlg').close(); render(); toast('فرم ذخیره شد.'); }
  }
  else if (a === 'delform') {
    if (!confirm('این فرم حذف شود؟ فیلدهای ثبت‌شده در کتابخانه باقی می‌مانند.')) return;
    db.forms = db.forms.filter(x => x.id !== B.rec.id); save(); $('#bdlg').close(); render();
  }
});

/* ---------- information-form tabs inside the person / company / proposal dialogs ---------- */
const TAB_COLLS = ['people', 'teams', 'proposals'];
let FT = null; // { fids:[formId], fd:{formId:{fieldId:value}}, active }
const normTxt = s => normDigits(String(s ?? '')).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200e\u200f]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

/* returns an error message for a value that breaks the field's rule ('' when valid or empty) */
function checkValue(f, raw) {
  const r = f.rule || {}, v = String(raw ?? '').trim();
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
  proposals: { 'کد ملی': 'nationalCode', 'شناسه ملی': 'nationalCode', 'شناسه ملی شرکت': 'nationalCode', 'کد/شناسه ملی': 'nationalCode' },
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
        return `<div class="f">${lab}<input class="dim" disabled value="${esc(val)}" placeholder="مقدار فعلی: هنوز وارد نشده"><span class="hint">این فیلد ${where}.</span></div>`;
      }
      const v = ftVal(f);
      const inp = f.type === 'select'
        ? `<select data-fid="${f.id}"><option value="">—</option>${(f.rule.options || []).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}${v && !(f.rule.options || []).includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`
        : `<input data-fid="${f.id}" value="${esc(v)}"${f.type === 'number' ? ' inputmode="decimal" dir="ltr" style="text-align:right"' : ''}>`;
      return `<div class="f">${lab}${inp}<span class="hint">${esc(ruleText(f))}</span><span class="ferr" data-e="${f.id}">${esc(checkValue(f, v))}</span></div>`;
    }).join('')}</div>`;
}
/* multi-row forms (e.g. company members): one row of fields per item */
function rowInput(f, row, i) {
  const v = row[f.id] ?? '', lab = `<label class="l${f.required ? ' req' : ''}">${esc(f.name)}</label>`;
  const inp = f.type === 'select'
    ? `<select data-rf="${f.id}" data-ri="${i}"><option value="">—</option>${(f.rule.options || []).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}${v && !(f.rule.options || []).includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`
    : `<input data-rf="${f.id}" data-ri="${i}" value="${esc(v)}"${f.type === 'number' ? ' inputmode="decimal" dir="ltr" style="text-align:right"' : ''}>`;
  return `<div class="f">${lab}${inp}<span class="hint">${esc(ruleText(f))}</span><span class="ferr" data-re="${i}:${f.id}">${esc(checkValue(f, v))}</span></div>`;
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
          const e = !v && f.required ? 'الزامی است.' : checkValue(f, v);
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
      const e = !v && f.required ? 'الزامی است.' : checkValue(f, v);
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
    const er = document.querySelector(`[data-re="${i}:${f.id}"]`); if (er) er.textContent = checkValue(f, el.value);
    return;
  }
  if (!el.dataset.fid) return;
  const f = libField(el.dataset.fid);
  setFTValue(f, el.value);
  const er = document.querySelector(`[data-e="${f.id}"]`); if (er) er.textContent = checkValue(f, el.value);
  updateCounts();
});
