'use strict';
/* Sample data is loaded once, on the very first visit (when nothing is stored yet). */
function seedDemo() {
  const mk = (coll, rec) => { const r = { id: uid(), ...rec }; db[coll].push(r); return r; };

  const P = [
    mk('people', { first: 'مریم', last: 'رضایی', code: 'PERSON-1001', nationalCode: '0012345678', mobile: '09121234567', email: 'm.rezaei@example.edu', ptype: 'عضو هیئت علمی', status: 'active', university: 'دانشگاه تهران', faculty: 'دانشکده مهندسی برق و کامپیوتر', department: 'مهندسی نرم‌افزار', rank: 'دانشیار', specialty: 'مهندسی نرم‌افزار', expertise: 'هوش مصنوعی، تحول دیجیتال و معماری سامانه‌های سازمانی', papers: 42, hIndex: 18, finishedProjects: 9, runningProjects: 2, mainField: 'هوش مصنوعی و معماری سامانه‌های سازمانی', industryCollab: 'راهبری دو پروژه هوشمندسازی صنعتی' }),
    mk('people', { first: 'امیرحسین', last: 'کاظمی', ptype: 'عضو هیئت علمی', status: 'active', university: 'دانشگاه صنعتی شریف', faculty: 'دانشکده مهندسی و علم مواد', rank: 'استاد', specialty: 'مهندسی مواد', expertise: 'مواد پیشرفته، پایش هوشمند تجهیزات و نگهداری پیش‌بینانه', papers: 87, hIndex: 26, finishedProjects: 15, runningProjects: 3 }),
    mk('people', { first: 'نگار', last: 'صادقی', ptype: 'خبره / داور', status: 'active', university: 'دانشگاه علم و صنعت ایران', faculty: 'دانشکده مهندسی صنایع', rank: 'استادیار', specialty: 'سیستم‌های اطلاعاتی', expertise: 'تحلیل فرایند، داده‌کاوی صنعتی و مدیریت تحول دیجیتال', papers: 21, hIndex: 11, finishedProjects: 5, runningProjects: 1 }),
    mk('people', { first: 'پویان', last: 'میرزایی', ptype: 'پژوهشگر', status: 'active', university: 'دانشگاه صنعتی امیرکبیر', faculty: 'دانشکده مهندسی کامپیوتر', rank: 'دانشیار', specialty: 'هوش مصنوعی و رباتیک', expertise: 'بینایی ماشین، اینترنت اشیای صنعتی و دوقلوی دیجیتال', papers: 35, hIndex: 14, finishedProjects: 7, runningProjects: 2 }),
    mk('people', { first: 'الهام', last: 'حسینی', ptype: 'صنعتی / کارشناس', status: 'inactive', university: 'دانشگاه تربیت مدرس', faculty: 'دانشکده مهندسی برق و کامپیوتر', rank: 'خبره صنعتی', specialty: 'مهندسی فناوری اطلاعات', expertise: 'حاکمیت داده، امنیت اطلاعات و سامانه‌های تصمیم‌یار', papers: 9, hIndex: 5, finishedProjects: 4, runningProjects: 0 }),
  ];
  const prov = ['تهران', 'تهران', 'اصفهان', 'خراسان رضوی', 'فارس'];
  P.forEach((p, i) => Object.assign(p, {
    name: `${p.first} ${p.last}`,
    personTypes: [['ارزیاب', 'مجری'], ['ارزیاب'], ['ناظر'], ['مجری'], ['متقاضی']][i],
    activities: [['هیئت علمی'], ['هیئت علمی', 'فنی و مهندسی'], ['عمومی'], ['صنعتی و فناوری'], ['مدیریتی و اجرایی']][i],
    education: ['دکتری', 'دکتری', 'کارشناسی ارشد', 'دکتری', 'کارشناسی'][i], nationalCode: p.nationalCode || `00${i + 1}2345678`.slice(-10),
    mobile: p.mobile || `0912000000${i}`, email: p.email || `person${i + 1}@example.edu`,
  }));
  const T = [
    mk('teams', { name: 'شرکت راهکارهای هوشمند آریا', regNo: '123456', nationalId: '14001234567', founded: 1395, status: 'active', activity: 'هوش مصنوعی و تحلیل داده صنعتی', products: 'پلتفرم پایش هوشمند تجهیزات', members: [P[0].id, P[3].id], leaderId: P[0].id, ip: 'ثبت‌شده', marketSize: 500, lastSales: 12000, advantage: 'مدل‌های اختصاصی پیش‌بینی خرابی' }),
    mk('teams', { name: 'شرکت داده‌پردازان پیشرو', founded: 1398, status: 'active', activity: 'سامانه‌های سازمانی و حاکمیت داده', products: 'سامانه تصمیم‌یار مدیریتی', members: [P[2].id, P[4].id], leaderId: P[2].id, ip: 'در حال ثبت', marketSize: 300 }),
    mk('teams', { name: 'شرکت مهندسی دیدار داده', founded: 1400, status: 'active', activity: 'بینایی ماشین', products: 'سامانه بازرسی تصویری', members: [P[3].id, P[1].id], leaderId: P[1].id, ip: 'دانش فنی محرمانه' }),
  ];
  T.forEach((t, i) => Object.assign(t, {
    activities: [['هوش مصنوعی و داده'], ['نرم‌افزار و فناوری اطلاعات'], ['صنعت و تولید', 'هوش مصنوعی و داده']][i], nationalId: t.nationalId || `1400${i}000000`.slice(0, 11).padEnd(11, '1'),
    mobile: `0935000000${i}`, email: `info${i + 1}@company.example`,
  }));
  const R = [
    mk('rfps', { name: 'انتخاب مجری پروژه‌های دیجیتالی‌سازی شرکت‌های ذیل بنیاد', code: 'RFP-1001', origin: 'معاونت توسعه فناوری', status: 'published', startDate: '2026-08-23', endDate: '2026-10-07', desc: 'فراخوان انتخاب مجری', file: null }),
    mk('rfps', { name: 'داوری طرح‌های پژوهشی کاربردی و فناورانه', origin: 'صندوق فرصت‌های پژوهشی', status: 'draft', startDate: '', endDate: '2026-11-06', desc: '', file: null }),
  ];
  const base = { problem: 'مسئله اصلی طرح', trl: 5, evaluatorId: '', coordinatorId: '', reviewer: '', output: '' };
  const A = mk('proposals', { ...base, name: 'سامانه پایش هوشمند تجهیزات', rfpId: R[0].id, origin: '', teamId: T[0].id, contractorType: 'company', nationalCode: '14001234567', trl: 6, industry: 'فولاد', innovation: 'مدل ترکیبی پیش‌بینی خرابی', prototype: 'نمونه اولیه در یک خط تولید آزمایش شد', evaluatorId: P[0].id, coordinatorId: P[2].id, s1: 16, s2: 14, s3: 18, s4: 15, result: 'reviewing' });
  const B = mk('proposals', { ...base, name: 'تحلیل داده‌های مدیریتی بنیاد', rfpId: R[0].id, origin: '', teamId: T[1].id, contractorType: 'company', nationalCode: '14007654321', result: 'approved' });
  mk('proposals', { ...base, name: 'پروپوزال آزاد (بدون RFP)', rfpId: '', origin: 'عمومی', teamId: T[2].id, contractorType: 'person', nationalCode: '0012345678', result: 'needs_docs' });
  mk('projects', { proposalId: B.id, progress: 'in_progress', startDate: '2026-09-01', endDate: '2027-03-01', contractAmount: 24000000000, paidAmount: 8000000000, physicalProgress: 35 });
  save();
}
/* Sample forms (shared field library): loaded once, also for users who already have data. */
function seedForms() {
  const F = (name, type, rule, required = false) => { const f = { id: uid(), name, type, rule, required }; db.fields.push(f); return f; };
  const nat = F('کد ملی', 'number', { digits: 10, startsWith: '', endsWith: '', min: '', max: '' }, true);
  const cid = F('شناسه ملی شرکت', 'number', { digits: 11, startsWith: '', endsWith: '', min: '', max: '' });
  const papers = F('تعداد مقالات علمی', 'number', { digits: '', startsWith: '', endsWith: '', min: 0, max: 1000 });
  const hidx = F('شاخص H-index', 'number', { digits: '', startsWith: '', endsWith: '', min: 0, max: '' });
  const mobile = F('شماره همراه', 'number', { digits: 11, startsWith: '09', endsWith: '', min: '', max: '' });
  const company = F('نام شرکت', 'string', { minLen: 2, maxLen: 100 }, true);
  const months = F('مدت اجرا (ماه)', 'number', { digits: '', startsWith: '', endsWith: '', min: 1, max: 120 });
  const ip = F('وضعیت مالکیت فکری', 'select', { options: ['ثبت‌شده', 'در حال ثبت', 'دانش فنی محرمانه', 'فاقد مالکیت فکری'] });
  const rank = F('مرتبه علمی', 'select', { options: ['مربی', 'استادیار', 'دانشیار', 'استاد'] });
  const t = today();
  const sci = { id: uid(), target: 'people', name: 'مشخصات علمی اعضای هیئت علمی', desc: 'سوابق علمی استادان پیشنهادی', fieldIds: [nat.id, mobile.id, rank.id, papers.id, hidx.id], updatedAt: t };
  const p0 = db.people[0];                        // sample: first person already has this form partly filled
  if (p0 && p0.first === 'مریم') { p0.formIds = [sci.id]; p0.fieldData = { [rank.id]: 'دانشیار', [papers.id]: '42', [hidx.id]: '18' }; }
  db.forms.push(
    sci,
    { id: uid(), target: 'teams', name: 'سوابق پروژه‌های شرکت', desc: 'تجربه‌های اجرایی شرکت یا تیم', fieldIds: [company.id, cid.id, months.id], updatedAt: t },
    { id: uid(), target: 'teams', name: 'ظرفیت تجاری‌سازی', desc: '', fieldIds: [company.id, ip.id], updatedAt: t },
  );
}
let firstVisit = true;
try { firstVisit = localStorage.getItem(KEY) === null; } catch (e) {}
if (firstVisit) seedDemo();
/* Company members are collected through a multi-row form: one row per member (added once). */
function memberFields() {
  const F = (name, type, rule, required = false) => { const f = { id: uid(), name, type, rule, required }; db.fields.push(f); return f; };
  return [F('کد ملی عضو', 'number', { digits: 10, startsWith: '', endsWith: '', min: '', max: '' }, true), F('نام و نام خانوادگی عضو', 'string', { minLen: 2, maxLen: 100 }), F('نقش در تیم', 'string', { minLen: '', maxLen: 100 })];
}
function seedMembersForm() {
  const fs = memberFields();      // the member's national code identifies each row
  db.forms.push({ id: uid(), target: 'teams', repeat: true, rowKey: fs[0].id, name: 'اعضای تیم', desc: 'هر عضو یک ردیف؛ با کد ملی شناخته می‌شود', fieldIds: fs.map(f => f.id), updatedAt: today() });
}/* Sample evaluation: a numeric model over the sample scientific form, one draft LLM model and one topic (added once). */
function seedEval() {
  const fp = db.fields.find(f => /مقالات/.test(f.name)), fh = db.fields.find(f => /H-index/i.test(f.name));
  const sci = fp && db.forms.find(f => f.target === 'people' && f.fieldIds.includes(fp.id));
  if (!fp || !fh || !sci) return;
  const vals = [[42, 18], [87, 26], [21, 11], [35, 14], [9, 5]];
  db.people.forEach((p, i) => {
    if (!vals[i]) return;
    p.fieldData = { ...(p.fieldData || {}) };
    if (p.fieldData[fp.id] == null) p.fieldData[fp.id] = String(vals[i][0]);
    if (p.fieldData[fh.id] == null) p.fieldData[fh.id] = String(vals[i][1]);
    p.formIds = [...new Set([...(p.formIds || []), sci.id])];
  });
  const t = today();
  const m1 = { id: uid(), code: 'MDL-1', name: 'اثرگذاری علمی', desc: 'سنجش اثرگذاری علمی اعضا بر پایه‌ی تعداد مقالات و شاخص H-index', target: 'people', method: 'formula', inputs: [fp.id, fh.id],
    outputs: [{ key: 'science_score', name: 'امتیاز اثرگذاری علمی', formula: `min(100, ({{${tokOf(fp)}}} * 0.6) + ({{${tokOf(fh)}}} * 2))` }],
    prompt: '', scale: 100, status: 'configured', updatedAt: t };
  const m2 = { id: uid(), code: 'MDL-2', name: 'مدیریت ریسک فنی طرح', desc: 'تحلیل کیفیت شناسایی و کنترل ریسک‌های رسیدن به نمونه صنعتی', target: 'proposals', method: 'llm', inputs: [],
    outputs: [{ key: 'risk_score', name: 'امتیاز ریسک', formula: 'امتیاز ۰ تا ۱۰۰ برای کیفیت مدیریت ریسک' }], prompt: 'ریسک‌های فنی طرح را بر اساس پاسخ‌های متقاضی تحلیل کن.', scale: 100, status: 'draft', updatedAt: t };
  db.models.push(m1, m2);
  db.topics.push({ id: uid(), code: 'TOP-101', name: 'انتخاب ارزیاب علمی طرح‌ها', target: 'people', status: 'published', startDate: '2026-08-01', endDate: '2026-12-01', modelIds: [m1.id], updatedAt: t });
}if (!db.forms.length && !db.formsSeeded) { seedForms(); db.formsSeeded = true; save(); }
if (!db.membersFormSeeded) { seedMembersForm(); db.membersFormSeeded = true; db.membersFormV2 = true; save(); }
if (!db.membersFormV2) {                                           // the first sample «اعضای تیم» form had single fields; make it multi-row
  const old = db.forms.find(f => f.name === 'اعضای تیم' && f.target === 'teams');
  if (old) { const fs = memberFields(); Object.assign(old, { repeat: true, rowKey: fs[0].id, desc: 'هر عضو یک ردیف؛ با کد ملی شناخته می‌شود', fieldIds: fs.map(f => f.id), updatedAt: today() }); }
  db.membersFormV2 = db.membersFormV3 = true; save();
}
if (!db.membersFormV3) {                                           // members are identified by national code (required), the name is optional
  const mf = db.forms.find(f => f.name === 'اعضای تیم' && f.target === 'teams' && f.repeat);
  const byName = n => (mf ? mf.fieldIds.map(libField).find(f => f && f.name === n) : null);
  const nat = byName('کد ملی عضو'), nm = byName('نام و نام خانوادگی عضو');
  if (nat && nm) { nat.required = true; nm.required = false; mf.fieldIds = [nat.id, nm.id, ...mf.fieldIds.filter(id => id !== nat.id && id !== nm.id)]; mf.rowKey = nat.id; mf.desc = 'هر عضو یک ردیف؛ با کد ملی شناخته می‌شود'; }
  db.membersFormV3 = true; save();
}
if (ensureTeamCodes()) save();
if (ensurePropCodes()) save();
if (ensureFieldNos()) save();
if (!db.evalSeeded) { seedEval(); db.evalSeeded = true; save(); }
render();
