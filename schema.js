'use strict';
/* Entities: RFP, Proposal, Project (created from an approved proposal), Team (Company), Person. */

const PROGRESS = { not_started: 'شروع نشده', in_progress: 'در حال انجام', suspended: 'تعلیق', completed: 'تکمیل‌شده', cancelled: 'لغو شده' };
const RFP_STATUS = { draft: 'پیش‌نویس', published: 'منتشرشده', closed: 'پایان‌یافته' };
const RFP_STATUS_CLS = { draft: 'p-warn', published: 'p-ok', closed: '' };
const RESULT = { reviewing: 'در حال بررسی', needs_docs: 'نیاز به تکمیل مدارک و بررسی مجدد', rejected: 'رد شده', approved: 'تأیید (ثبت پروژه)' };
const RESULT_CLS = { reviewing: '', needs_docs: 'p-warn', rejected: 'p-bad', approved: 'p-ok' };
const ORIGINS = ['صندوق نوآور', 'صندوق باور', 'شرکت توسعه دانش‌بنیان سینا', 'صندوق فرصت‌های پژوهشی', 'معاونت توسعه فناوری', 'موسسه توسعه آموزشی و پژوهشی سینا', 'معاونت ترویج نوآوری', 'صندوق جوانه', 'عمومی'];
const TEAM_KIND = { company: 'شرکت', team: 'تیم' };
const teamKind = t => t.kind || 'company';
const CONTRACTOR = { company: 'شرکت', team: 'تیم', person: 'شخص' };
const showIfOk = (f, o) => !f.showIf || [].concat(f.showIf[1]).includes(o[f.showIf[0]]);
const applicantName = p => p.contractorType === 'person' && p.personId ? pName(get('people', p.personId) || {}) : get('teams', p.teamId)?.name;
const ACTIVE = { active: 'فعال', inactive: 'غیرفعال' };
const ACTIVE_CLS = { active: 'p-ok', inactive: '' };
const PERSON_TYPES = ['عضو هیئت علمی', 'خبره / داور', 'پژوهشگر', 'صنعتی / کارشناس'];
const RANKS = ['مربی', 'استادیار', 'دانشیار', 'استاد', 'خبره صنعتی'];
const IP_STATUS = ['ثبت‌شده', 'در حال ثبت', 'دانش فنی محرمانه', 'فاقد مالکیت فکری'];
const PROVINCES = ['آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام', 'بوشهر', 'تهران', 'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی', 'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان', 'سیستان و بلوچستان', 'فارس', 'قزوین', 'قم', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد', 'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد'];
const PERSON_ROLES = ['متقاضی', 'ارزیاب', 'مجری', 'ناظر'];
const ACTIVITY_AREAS = ['عمومی', 'هیئت علمی', 'پژوهشگر و پژوهشی', 'صنعتی و فناوری', 'فنی و مهندسی', 'مدیریتی و اجرایی', 'مالی و اقتصادی', 'حقوقی'];
const TEAM_ACTIVITIES = ['هوش مصنوعی و داده', 'نرم‌افزار و فناوری اطلاعات', 'صنعت و تولید', 'انرژی و نفت و گاز', 'سلامت و دارو', 'کشاورزی و صنایع غذایی', 'ساختمان و عمران', 'حمل‌ونقل و لجستیک', 'مالی و بانکی', 'آموزش و پژوهش'];
/* every company gets a numeric system id (1, 2, 3, …) that links forms and Excel rows to it */
const nextTeamCode = () => { let m = 0; db.teams.forEach(t => { if (/^\d+$/.test(t.code || '')) m = Math.max(m, +t.code); }); return String(m + 1); };
function ensureTeamCodes() {
  let ch = false;
  db.teams.filter(t => /^TEAM-\d+$/.test(t.code || '')).sort((a, b) => parseInt(a.code.slice(5)) - parseInt(b.code.slice(5)))   // older «TEAM-1001» ids -> numbers
    .forEach(t => { t.code = ''; t.code = nextTeamCode(); ch = true; });
  db.teams.forEach(t => { if (!t.code) { t.code = nextTeamCode(); ch = true; } });
  return ch;
}const EDU_LEVELS = ['دیپلم', 'کاردانی', 'کارشناسی', 'کارشناسی ارشد', 'دکتری'];
/* every proposal gets a system id «prop-1», «prop-2», ... when it is created; it can't be edited */
const nextPropCode = () => { let m = 0; db.proposals.forEach(p => { const x = /^prop-(\d+)$/.exec(p.code || ''); if (x) m = Math.max(m, +x[1]); }); return 'prop-' + (m + 1); };
function ensurePropCodes() {
  let ch = false;
  db.proposals.forEach(p => { if (!/^prop-\d+$/.test(p.code || '') && !p.code) { p.code = nextPropCode(); ch = true; } });
  return ch;
}
const CODE_PREFIX = { rfps: 'RFP', proposals: 'PRP', teams: 'TEAM', people: 'PERSON' };
const toOpts = o => Object.entries(o);
const listOpts = a => a.map(x => [x, x]);
const badge = (txt, cls) => `<span class="pill ${cls || ''}">${esc(txt)}</span>`;
const two = (a, b) => `<div>${a}</div>${b ? `<small class="sm">${b}</small>` : ''}`;
const dash = '<span class="mut">—</span>';
const normDigits = s => String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const teamOptions = () => db.teams.map(t => [t.id, t.name]);
const peopleOpts = () => db.people.map(p => [p.id, pName(p)]);
const reviewerOptions = () => [
  ...db.people.map(p => ['p:' + p.id, 'شخص: ' + pName(p)]),
  ...db.teams.map(t => ['t:' + t.id, 'شرکت/تیم: ' + t.name]),
];
const projectOf = p => db.projects.find(x => x.proposalId === p.id);
const originOf = p => get('rfps', p.rfpId)?.origin || p.origin || '';

/* ---------- field specs ---------- */
const FIELDS = {
  rfps: () => [
    { sec: 'مشخصات RFP' },
    { k: 'name', label: 'عنوان', req: 1, wide: 1 },
    { k: 'code', label: 'شناسه (ID)', dir: 'ltr' },
    { k: 'origin', label: 'معاونت', type: 'select', opts: () => listOpts(ORIGINS), blank: '— انتخاب کنید —', req: 1, hint: 'معاونتی که فراخوان از آن آمده است.' },
    { k: 'status', label: 'وضعیت', type: 'select', opts: () => toOpts(RFP_STATUS), req: 1, def: 'draft' },
    { k: 'startDate', label: 'تاریخ شروع', type: 'date' },
    { k: 'endDate', label: 'تاریخ پایان', type: 'date' },
    { k: 'file', label: 'فایل فراخوان', type: 'file' },
    { k: 'desc', label: 'توضیحات', type: 'textarea', wide: 1 },
  ],
  proposals: () => [
    { sec: 'اطلاعات پایه' },
    { k: 'name', label: 'عنوان پروپوزال', req: 1, wide: 1 },
    { k: 'code', label: 'شناسه (ID)', dir: 'ltr', wide: 1, hideNew: true, ro: () => true, xhint: 'برای پروپوزال جدید خالی بگذارید تا شناسه خودکار ساخته شود؛ برای به‌روزرسانی، شناسهٔ موجود را بنویسید.' },
    { k: 'rfpId', label: 'RFP', type: 'select', opts: () => db.rfps.map(r => [r.id, r.name]), blank: 'بدون RFP' },
    { k: 'origin', label: 'معاونت', type: 'select', opts: () => listOpts(ORIGINS), blank: '— انتخاب کنید —', req: 1,
      get: rec => originOf(rec), ro: rec => !!rec.rfpId },
    { k: 'contractorType', label: 'نوع متقاضی', type: 'select', opts: () => toOpts(CONTRACTOR), req: 1, blank: '— انتخاب کنید —' },
    { k: 'applicantId', label: 'نام و شناسه متقاضی', type: 'lookup', req: 1, xl: false,
      get: rec => rec.contractorType === 'person' ? rec.personId : rec.teamId,
      pool: type => type === 'person'
        ? db.people.map(p => ({ id: p.id, name: pName(p), code: p.nationalCode || '', find: [pName(p), p.nationalCode] }))
        : db.teams.filter(t => teamKind(t) === type).map(t => { const code = type === 'company' ? t.nationalId || '' : get('people', t.leaderId)?.nationalCode || ''; return { id: t.id, name: t.name, code, find: [t.name, code] }; }) },
    { k: 'teamId', dlg: false, label: 'نام شرکت / نام تیم', showIf: ['contractorType', ['company', 'team']], type: 'select', opts: teamOptions, req: 1, blank: '— انتخاب کنید —' },
    { k: 'personId', dlg: false, label: 'نام شخص', showIf: ['contractorType', ['person']], type: 'select', opts: peopleOpts, req: 1, blank: '— انتخاب کنید —' },
    { k: 'nationalCode', type: 'hidden', xl: false },   // copied from the chosen applicant on save
    { sec: 'نتیجه بررسی' },
    { k: 'result', label: 'نتیجه بررسی', type: 'select', opts: () => toOpts(RESULT), req: 1, def: 'reviewing', wide: 1,
      locked: rec => rec.result === 'approved', },
    { static: rec => (rec.exitLog || []).length
        ? `<b>سوابق خروج از پروژه:</b><br>${rec.exitLog.map(l => `${fdate(l.date)} — ${esc(l.reason)}`).join('<br>')}` : '' },
  ],
  projects: () => [
    { static: rec => `<b>پروژه:</b> ${esc(get('proposals', rec.proposalId)?.name || '—')}<br><span class="mut">تیم مجری: ${esc(applicantName(get('proposals', rec.proposalId) || {}) || '—')}</span>` },
    { sec: 'اطلاعات اجرایی' },
    { k: 'progress', label: 'وضعیت پیشرفت', type: 'select', opts: () => toOpts(PROGRESS), req: 1, def: 'not_started', wide: 1 },
    { k: 'startDate', label: 'تاریخ شروع پروژه', type: 'date' },
    { k: 'endDate', label: 'تاریخ پایان پروژه', type: 'date' },
    { sec: 'مالی و پیشرفت' },
    { k: 'contractAmount', label: 'مجموع مبلغ قرارداد (ریال)', type: 'number', min: 0 },
    { k: 'paidAmount', label: 'مجموع مبلغ پرداخت‌شده (ریال)', type: 'number', min: 0 },
    { k: 'physicalProgress', label: 'درصد پیشرفت فیزیکی', type: 'number', min: 0, max: 100, wide: 1 },
  ],
  teams: () => [
    { sec: 'اطلاعات پایه' },
    { static: rec => rec.code ? `<b>شناسه شرکت:</b> <span dir="ltr">${esc(rec.code)}</span> <span class="mut">— در اکسل فرم‌ها از این شناسه برای اتصال اطلاعات استفاده کنید.</span>` : 'شناسه شرکت پس از ذخیره به‌صورت خودکار ساخته می‌شود؛ در اکسل فرم‌ها از آن برای اتصال اطلاعات استفاده کنید.' },
    { k: 'name', label: 'نام تیم / شرکت', req: 1, wide: 1 },
    { k: 'kind', label: 'نوع', type: 'select', opts: () => toOpts(TEAM_KIND), def: 'company' },
    { k: 'nationalId', label: 'شناسه ملی شرکت', dir: 'ltr', hint: '۱۱ رقم عددی', req: 1, showIf: ['kind', ['company']] },
    { k: 'leaderId', label: 'مسئول تیم (نام — کد ملی)', type: 'lookup', typeKey: 'kind', req: 1, xl: false, showIf: ['kind', ['team']], wide: 1,
      pool: () => db.people.map(p => ({ id: p.id, name: pName(p), code: p.nationalCode || '', find: [pName(p), p.nationalCode] })) },
    { k: 'leaderCode', label: 'کد ملی مسئول تیم', dir: 'ltr', dlg: false, showIf: ['kind', ['team']] },
    { k: 'mobile', label: 'شماره همراه شرکت (رابط)', dir: 'ltr', hint: 'مثال: 09121234567' },
    { k: 'email', label: 'ایمیل', dir: 'ltr' },
    { k: 'activities', label: 'حوزه فعالیت', type: 'multidrop', opts: () => listOpts(TEAM_ACTIVITIES), hint: 'یک یا چند مورد' },
  ],
  people: () => [
    { sec: 'اطلاعات پایه' },
    { k: 'name', label: 'نام و نام خانوادگی', req: 1, get: rec => rec.name ?? ((rec.first || rec.last) ? pName(rec) : '') },
    { k: 'personTypes', label: 'نوع شخص', type: 'multidrop', opts: () => listOpts(PERSON_ROLES), hint: 'یک یا چند مورد' },
    { k: 'nationalCode', label: 'کد ملی', req: 1, dir: 'ltr', hint: '۱۰ رقم عددی' },
    { k: 'education', label: 'مقطع تحصیلی', type: 'select', opts: () => listOpts(EDU_LEVELS), blank: '— انتخاب کنید —', req: 1 },
    { k: 'mobile', label: 'شماره همراه', dir: 'ltr', hint: 'مثال: 09121234567' },
    { k: 'email', label: 'ایمیل', dir: 'ltr' },
    { k: 'activities', label: 'حوزه فعالیت', type: 'multidrop', opts: () => listOpts(ACTIVITY_AREAS), wide: 1, hint: 'یک یا چند مورد' },
  ],
};

/* ---------- table configs ---------- */
const propCount = r => db.proposals.filter(p => p.rfpId === r.id).length;
const scoreSum = p => {
  const v = [1, 2, 3, 4].map(i => p['s' + i]).filter(x => x !== '' && x != null);
  return v.length ? { sum: v.reduce((a, b) => a + b, 0), max: v.length * 20 } : null;
};
const scoreCell = p => { const s = scoreSum(p); return s ? `${nf(s.sum)} از ${nf(s.max)}` : dash; };
const orNone = (v, none = dash) => v ? esc(v) : none;
const formsCell = r => { const ns = (r.formIds || []).map(id => get('forms', id)?.name).filter(Boolean); return ns.length ? `${nf(ns.length)} فرم<small class="sm">${ns.map(esc).join('، ')}</small>` : dash; };
const rfpName =p => orNone(get('rfps', p.rfpId)?.name, '<span class="mut">بدون RFP</span>');
const teamName = p => orNone(applicantName(p));
const period = r => r.startDate ? `${fdate(r.startDate)}${r.endDate ? ' تا ' + fdate(r.endDate) : ''}` : (r.endDate ? 'تا ' + fdate(r.endDate) : '—');
const numRaw = v => v === '' || v == null ? -1 : v;
const prop = pr => get('proposals', pr.proposalId);

const CFG = {
  rfps: {
    title: 'درخواست‌های پروپوزال (RFP)', sub: 'معاونت، بازه زمانی، فایل و پروپوزال‌های مرتبط با هر RFP را یکجا مدیریت کنید.',
    coll: 'rfps', single: 'RFP', canAdd: 1, sub1: r => r.code,
    rows: () => db.rfps,
    cols: [
      ['عنوان RFP', r => esc(r.name)],
      ['معاونت', r => esc(r.origin)],
      ['وضعیت', r => badge(RFP_STATUS[r.status] || '—', RFP_STATUS_CLS[r.status])],
      ['بازه زمانی', r => period(r), r => r.startDate || r.endDate || ''],
      ['فایل', r => r.file ? (r.file.data ? `<a href="${r.file.data}" download="${esc(r.file.name)}">${esc(r.file.name)}</a>` : esc(r.file.name)) : dash],
      ['پروپوزال‌ها', r => `<a href="#" data-act="proposals-of" data-id="${r.id}">${nf(propCount(r))} پروپوزال</a>`, r => propCount(r)],
    ],
    extra: r => `<button class="mini" data-act="new-proposal" data-id="${r.id}">+ پروپوزال</button>`,
    search: r => [r.name, r.code, r.origin, r.desc],
  },
  proposals: {
    title: 'پروپوزال‌ها', sub: 'پروپوزال‌های ثبت‌شده، معاونت، تیم انجام‌دهنده و نتیجه بررسی. پروپوزال تأییدشده به‌صورت خودکار در بخش پروژه‌ها ثبت می‌شود.',
    coll: 'proposals', single: 'پروپوزال', canAdd: 1, sub1: p => p.code,
    rows: () => db.proposals.filter(p => !filter.rfp || p.rfpId === filter.rfp),
    cols: [
      ['عنوان پروپوزال', p => esc(p.name)],
      ['معاونت', p => orNone(originOf(p))],
      ['RFP', rfpName],
      ['نوع متقاضی', p => p.contractorType ? badge(CONTRACTOR[p.contractorType], '') : dash, p => p.contractorType || ''],
      ['نام متقاضی', p => teamName(p), p => applicantName(p) || ''],
      ['نتیجه بررسی', p => badge(RESULT[p.result] || '—', RESULT_CLS[p.result])],
      ['شناسه ملی شرکت', p => p.contractorType === 'company' ? esc(p.nationalCode || '') || dash : dash, p => p.contractorType === 'company' ? p.nationalCode || '' : ''],
      ['کد ملی مسئول', p => p.contractorType === 'team' || p.contractorType === 'person' ? esc(p.nationalCode || '') || dash : dash, p => p.contractorType === 'team' || p.contractorType === 'person' ? p.nationalCode || '' : ''],
    ],
    search: p => [p.name, p.code, originOf(p), p.nationalCode, applicantName(p), get('rfps', p.rfpId)?.name],
  },
  projects: {
    title: 'پروژه‌ها', sub: 'پروپوزال‌های تأییدشده. پروژه فقط از طریق تأیید پروپوزال ساخته می‌شود و با ذکر دلیل می‌توان آن را از پروژه خارج کرد.',
    coll: 'projects', single: 'پروژه', canAdd: 0, sub1: pr => prop(pr)?.code,
    rows: () => db.projects,
    cols: [
      ['عنوان پروژه', pr => esc(prop(pr)?.name || '')],
      ['تیم مجری', pr => teamName(prop(pr) || {})],
      ['وضعیت پیشرفت', pr => `<select class="inline" data-act="progress" data-id="${pr.id}">${toOpts(PROGRESS).map(([v, l]) => `<option value="${v}"${(pr.progress || 'not_started') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`, pr => PROGRESS[pr.progress || 'not_started']],
      ['تاریخ شروع پروژه', pr => fdate(pr.startDate), pr => pr.startDate || ''],
      ['تاریخ پایان پروژه', pr => fdate(pr.endDate), pr => pr.endDate || ''],
      ['مجموع مبلغ قرارداد (ریال)', pr => nf(pr.contractAmount), pr => numRaw(pr.contractAmount)],
      ['درصد پیشرفت فیزیکی', pr => pr.physicalProgress === '' || pr.physicalProgress == null ? '—' : `${nf(pr.physicalProgress)}٪`, pr => numRaw(pr.physicalProgress)],
      ['مجموع مبلغ پرداخت‌شده (ریال)', pr => nf(pr.paidAmount), pr => numRaw(pr.paidAmount)],
    ],
    search: pr => [prop(pr)?.name, prop(pr)?.code, applicantName(prop(pr) || {})],
  },
  teams: {
    title: 'تیم / شرکت', sub: 'شرکت‌ها و تیم‌های متقاضی با اطلاعات پایه و فرم‌های تکمیلی. به هر شرکت یک شناسه‌ی خودکار تعلق می‌گیرد.',
    coll: 'teams', single: 'تیم', addLabel: 'تیم / شرکت', canAdd: 1,
    rows: () => db.teams,
    cols: [
      ['تیم / شرکت', t => esc(t.name)],
      ['نوع', t => badge(TEAM_KIND[teamKind(t)], ''), t => teamKind(t)],
      ['شناسه شرکت', t => t.code ? `<span dir="ltr" class="codechip">${esc(t.code)}</span>` : dash, t => t.code || ''],
      ['شناسه ملی / کد ملی مسئول', t => teamKind(t) === 'team' ? (get('people', t.leaderId) ? esc(`${pName(get('people', t.leaderId))} — ${get('people', t.leaderId).nationalCode || ''}`) : dash) : orNone(t.nationalId)],
      ['شماره همراه', t => orNone(t.mobile)],
      ['حوزه فعالیت', t => (t.activities || []).length ? t.activities.map(x => badge(x, '')).join(' ') : dash, t => (t.activities || []).join('،')],
      ['فرم‌ها', t => formsCell(t), t => (t.formIds || []).length],
      ['پروپوزال‌ها', t => orNone(db.proposals.filter(p => p.teamId === t.id).map(p => p.name).join('، '))],
    ],
    search: t => [t.name, t.code, t.nationalId, t.mobile, t.email, ...(t.activities || [])],
    export: { name: 'لیست شرکت‌ها', cols: [
      ['شناسه شرکت', t => t.code], ['نام تیم / شرکت', t => t.name], ['نوع', t => TEAM_KIND[teamKind(t)]], ['شناسه ملی شرکت', t => t.nationalId], ['کد ملی مسئول تیم', t => get('people', t.leaderId)?.nationalCode || ''], ['شماره همراه شرکت (رابط)', t => t.mobile],
      ['ایمیل', t => t.email], ['حوزه فعالیت', t => (t.activities || []).join('، ')] ] },
  },  people: {
    title: 'اشخاص', sub: 'اشخاص با اطلاعات پایه و فرم‌های تکمیلی انتخاب‌شده برای هر شخص.',
    coll: 'people', single: 'شخص', canAdd: 1, sub1: p => (p.activities || []).join('، '),
    rows: () => db.people,
    cols: [
      ['شخص', p => esc(pName(p))],
      ['نوع شخص', p => (p.personTypes || []).length ? p.personTypes.map(x => badge(x, 'p-blue')).join(' ') : dash, p => (p.personTypes || []).join('،')],
      ['کد ملی', p => orNone(p.nationalCode)],
      ['مقطع تحصیلی', p => orNone(p.education)],
      ['شماره همراه', p => orNone(p.mobile)],
      ['ایمیل', p => orNone(p.email)],
      ['فرم‌ها', p => formsCell(p), p => (p.formIds || []).length],
      ['تیم‌ها', p => db.teams.filter(t => (t.members || []).includes(p.id)).map(t => esc(t.name)).join('، ') || dash],
    ],
    search: p => [pName(p), p.nationalCode, p.mobile, p.email, p.education],
  },
};

/* ---------- extra validation ---------- */
const VALID = {
  rfps: o => (o.endDate && o.startDate && o.endDate < o.startDate) ? 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.' : '',
  proposals: o => {
    if ('applicantId' in o) { if (o.contractorType === 'person') o.personId = o.applicantId; else o.teamId = o.applicantId; delete o.applicantId; }
    if (o.contractorType === 'person') o.teamId = ''; else o.personId = '';              // only the chosen applicant kind is kept
    const src = o.contractorType === 'person' ? get('people', o.personId) : get('teams', o.teamId);   // the applicant's national code comes from its record
    o.nationalCode = !src ? '' : o.contractorType === 'person' ? src.nationalCode || '' : o.contractorType === 'company' ? src.nationalId || '' : get('people', src.leaderId)?.nationalCode || '';
    return '';
  },
  people: o => {
    o.nationalCode = normDigits(o.nationalCode).trim();
    o.mobile = normDigits(o.mobile).replace(/[\s-]/g, '');
    if (!/^\d{10}$/.test(o.nationalCode)) return 'کد ملی باید دقیقاً ۱۰ رقم عددی باشد.';
    if (o.mobile && !/^09\d{9}$/.test(o.mobile)) return 'شماره همراه باید ۱۱ رقم و با 09 شروع شود.';
    return !o.email || EMAIL_RE.test(o.email) ? '' : 'ایمیل معتبر نیست.';
  },
  teams: o => {
    o.nationalId = normDigits(o.nationalId).trim();
    o.mobile = normDigits(o.mobile).replace(/[\s-]/g, '');
    if ((o.kind || 'company') === 'team') {                                   // a team is identified by its leader's national code
      o.nationalId = '';
      if (o.leaderCode) { const lp = db.people.find(p => normDigits(p.nationalCode) === normDigits(o.leaderCode).trim()); if (!lp) return 'شخصی با این کد ملی مسئول تیم ثبت نشده است.'; o.leaderId = lp.id; }
      delete o.leaderCode;
      if (!o.leaderId || !get('people', o.leaderId)) return 'کد ملی مسئول تیم الزامی است؛ مسئول را از بین اشخاص ثبت‌شده انتخاب کنید.';
    } else {
      o.leaderId = ''; delete o.leaderCode;
      if (!o.nationalId) return 'شناسه ملی شرکت الزامی است.';
    }
    if (o.nationalId && !/^\d{11}$/.test(o.nationalId)) return 'شناسه ملی شرکت باید دقیقاً ۱۱ رقم عددی باشد.';
    if (o.mobile && !/^09\d{9}$/.test(o.mobile)) return 'شماره همراه باید ۱۱ رقم و با 09 شروع شود.';
    return !o.email || EMAIL_RE.test(o.email) ? '' : 'ایمیل معتبر نیست.';
  },  projects: o => {
    if (o.endDate && o.startDate && o.endDate < o.startDate) return 'تاریخ پایان پروژه نمی‌تواند قبل از تاریخ شروع باشد.';
    if (o.contractAmount !== '' && o.paidAmount !== '' && o.paidAmount > o.contractAmount) return 'مبلغ پرداخت‌شده نمی‌تواند بیشتر از مبلغ قرارداد باشد.';
    return '';
  },
};
