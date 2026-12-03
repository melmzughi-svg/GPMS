// Sample data: 3 departments, 10 projects at different stages. All names are fictional.
import { STAGES, CRITERIA, DEFAULT_SETTINGS, DEMO_TODAY, addDays } from './store.js';

const U = (id, en, ar, primary, roles, dept) => ({ id, name_en: en, name_ar: ar, primary, roles: roles.map(r => ({ role: r, dept })), dept });
export function buildSeed(today = DEMO_TODAY) {
  const users = [
    U('sup1', 'Dr. Khaled Al-Tajouri', 'د. خالد التاجوري', 'supervisor', ['supervisor'], 'ME'),
    U('sup2', 'Dr. Salma Ben Omran', 'د. سالمة بن عمران', 'supervisor', ['supervisor'], 'ME'),
    U('sup3', 'Dr. Abdulsalam Al-Werfalli', 'د. عبدالسلام الورفلي', 'supervisor', ['supervisor'], 'PE'),
    U('sup4', 'Dr. Huda Al-Zawi', 'د. هدى الزاوي', 'supervisor', ['supervisor'], 'PE'),
    U('sup5', 'Dr. Mahmoud Al-Fitouri', 'د. محمود الفيتوري', 'supervisor', ['supervisor'], 'BME'),
    U('sup6', 'Dr. Najat Al-Misrati', 'د. نجاة المصراتي', 'supervisor', ['supervisor'], 'BME'),
    U('cooME', 'Dr. Tariq Ben Saleh', 'د. طارق بن صالح', 'coordinator', ['coordinator'], 'ME'),
    U('cooPE', 'Dr. Faraj Al-Mabrouk', 'د. فرج المبروك', 'coordinator', ['coordinator'], 'PE'),
    U('cooBME', 'Dr. Amal Al-Sharif', 'د. أمل الشريف', 'coordinator', ['coordinator'], 'BME'),
    U('hodME', 'Prof. Mustafa Al-Hadi', 'أ.د. مصطفى الهادي', 'hod', ['hod'], 'ME'),
    U('hodPE', 'Prof. Omar Ben Ali', 'أ.د. عمر بن علي', 'hod', ['hod'], 'PE'),
    U('hodBME', 'Prof. Fatima Al-Amin', 'أ.د. فاطمة الأمين', 'hod', ['hod'], 'BME'),
    U('com1', 'Dr. Adel Al-Sghayer', 'د. عادل الصغير', 'committee', ['committee'], 'BME'),
    U('com2', 'Dr. Iman Al-Tumi', 'د. إيمان التومي', 'committee', ['committee'], 'BME'),
    U('ext1', 'Dr. Hisham Al-Kilani', 'د. هشام الكيلاني', 'external', ['external'], null),
    U('cos1', 'Eng. Yousef Al-Barasi', 'م. يوسف البرعصي', 'cosupervisor', ['cosupervisor'], 'PE'),
    U('qo', 'Eng. Rania Al-Tarhouni', 'م. رانيا الترهوني', 'quality', ['quality'], null),
    U('adm', 'System administrator', 'مدير النظام', 'admin', ['admin'], null),
    U('dean', 'Dean (viewer)', 'العميد (عرض فقط)', 'dean', ['dean'], null),
  ];
  const st = [['Ahmed Al-Mahdi', 'أحمد المهدي'], ['Sara Ben Younes', 'سارة بن يونس'], ['Mohammed Al-Triki', 'محمد التريكي'], ['Aisha Al-Ferjani', 'عائشة الفرجاني'], ['Ali Abu Zeid', 'علي أبوزيد'], ['Mariam Al-Gadi', 'مريم القاضي'], ['Omar Al-Jazwi', 'عمر الجازوي'], ['Nour Salem', 'نور سالم'], ['Ibrahim Al-Shibani', 'إبراهيم الشيباني'], ['Hana Al-Drisi', 'هناء الدريسي'], ['Yousef Ben Ramadan', 'يوسف بن رمضان'], ['Reem Al-Obeidi', 'ريم العبيدي'], ['Hamza Al-Zintani', 'حمزة الزنتاني'], ['Lina Abu Shaala', 'لينا أبوشعالة'], ['Anas Al-Tawil', 'أنس الطويل'], ['Asma Al-Rajhi', 'أسماء الراجحي'], ['Zaid Al-Houni', 'زيد الهوني'], ['Malak Ben Amer', 'ملاك بن عامر'], ['Salem Al-Naas', 'سالم النعاس'], ['Dana Al-Swayah', 'دانة السويح']];
  st.forEach((n, i) => users.push({ id: 's' + (i + 1), name_en: n[0], name_ar: n[1], primary: 'student', roles: [{ role: 'student' }], dept: null, student_no: '0221' + String(1001 + i) }));

  // [id, dept, title_en, title_ar, type, source, partner, ethics, confidential, stage, state, dueOffset, supervisor, members, SOs]
  const P = [
    ['ME-2627-001', 'ME', 'Design and testing of a solar-assisted absorption cooling unit for the Tripoli climate', 'تصميم واختبار وحدة تبريد امتصاصية مدعومة بالطاقة الشمسية لمناخ طرابلس', 'design', 'academic', '', 0, 0, 5, 'open', 20, 'sup1', ['s1', 's2', 's3'], [1, 2, 6]],
    ['ME-2627-002', 'ME', 'CFD analysis of film cooling on a gas turbine blade', 'تحليل التبريد الغشائي لريشة توربين غازي باستخدام ديناميكا الموائع الحسابية', 'simulation', 'academic', '', 0, 0, 3, 'open', -9, 'sup1', ['s4', 's5'], [1, 6, 7]],
    ['ME-2627-003', 'ME', 'Design of a small-scale solar still for coastal communities', 'تصميم مقطّر شمسي صغير للمجتمعات الساحلية', 'design', 'academic', '', 0, 0, 7, 'submitted', 12, 'sup2', ['s6', 's7'], [1, 2, 4]],
    ['ME-2627-004', 'ME', 'Vibration-based condition monitoring of centrifugal pumps', 'مراقبة حالة المضخات الطاردة المركزية بتحليل الاهتزازات', 'experimental', 'industry', 'Brega', 0, 0, 2, 'endorsed', 6, 'sup2', ['s8'], [1, 6]],
    ['PE-2627-001', 'PE', 'Waterflooding performance simulation of a sandstone reservoir in the Sirte Basin', 'محاكاة أداء الغمر المائي لمكمن رملي في حوض سرت', 'simulation', 'industry', 'NOC operating company', 0, 1, 6, 'open', 10, 'sup3', ['s9', 's10'], [1, 6, 7]],
    ['PE-2627-002', 'PE', 'Artificial lift selection for mature wells using nodal analysis', 'اختيار طريقة الرفع الصناعي للآبار الناضجة باستخدام التحليل العقدي', 'simulation', 'academic', '', 0, 0, 4, 'open', -18, 'sup4', ['s11', 's12'], [1, 2]],
    ['PE-2627-003', 'PE', 'Evaluation of corrosion inhibitors for crude oil pipelines', 'تقييم مثبطات التآكل في خطوط أنابيب النفط الخام', 'experimental', 'industry', 'Brega', 0, 0, 8, 'open', 5, 'sup3', ['s13', 's14'], [1, 4, 6]],
    ['BME-2627-001', 'BME', 'Low-cost wireless ECG monitor', 'جهاز تخطيط قلب لاسلكي منخفض التكلفة', 'design', 'academic', '', 1, 0, 10, 'open', 9, 'sup5', ['s15', 's16'], [1, 2, 4]],
    ['BME-2627-002', 'BME', 'Deep-learning classification of chest X-ray images using anonymized hospital data', 'تصنيف صور الأشعة السينية للصدر بالتعلم العميق باستخدام بيانات مستشفى مجهولة الهوية', 'software', 'industry', 'Teaching hospital', 1, 0, 4, 'open', -8, 'sup6', ['s17', 's18'], [1, 4, 6]],
    ['BME-2526-004', 'BME', 'Sensor-array cushion for pressure-ulcer prevention in wheelchair users', 'وسادة بمصفوفة حساسات للوقاية من قرح الضغط لمستخدمي الكراسي المتحركة', 'design', 'academic', '', 1, 0, 12, 'open', 120, 'sup5', ['s19', 's20'], [1, 2, 5]],
  ];
  const S = { v: 1, lang: 'ar', userId: 's1', today, year: '2627', seq: 1000, users, settings: { ...DEFAULT_SETTINGS }, projects: [], titles: [], documents: [], gates: [], logbook: [], meetings: [], risks: [], comments: [], notifications: [], escalations: [], exceptions: [], audit: [], scores: [], similarity: {}, declarations: {}, ethics: {}, committees: {}, slots: {}, grades: {}, corrections: {}, archive: {}, papers: {}, refs: {} };
  let n = 0; const id = p => p + '_' + (++n);
  for (const [pid, dept, te, ta, type, source, partner, ethics, conf, stage, state, dueOff, sup, members, so] of P) {
    const p = { id: pid, dept, year: pid.split('-')[1], title_en: te, title_ar: ta, type, source, partner, ethics: !!ethics, confidential: !!conf, leader: members[0], members, supervisor: sup, cosup: pid === 'PE-2627-001' ? 'cos1' : null, stage, status: 'green', so, week: Math.min(22, stage * 3), stages: [] };
    // past stages: approved, each closed about three weeks before the next
    let back = today; const closes = [];
    for (let i = stage - 1; i >= 0; i--) { back = addDays(back, -(i === stage - 1 ? 10 : 21)); closes[i] = back; }
    STAGES.forEach((d, i) => {
      if (i < stage) { const late = pid === 'PE-2627-002' && i === 3; p.stages.push({ state: 'approved', opened_at: addDays(closes[i], -20), due: addDays(closes[i], late ? -4 : 3), closed_at: closes[i], cycles: i === 7 ? (pid === 'BME-2526-004' ? 3 : 2) : 0 });
        d.docs.forEach(k => S.documents.push({ id: id('d'), pid, stage: i, kind: k, versions: [{ v: 1, name: `${pid}_${k}_v1.pdf`, size: 400000 + 37000 * i, sha256: '', by: members[0], at: addDays(closes[i], -5) }] }));
        if (i >= 1) S.gates.push({ id: id('g'), pid, stage: i, decision: 'approved', by: d.approver === 'supervisor' ? sup : d.approver === 'hod' ? 'hod' + dept : d.approver === 'chair' ? 'com1' : 'coo' + dept, role: d.approver, at: closes[i], comments: '', minute: i === 1 ? `${dept}/2026/07` : '', versions: d.docs.map(k => k + ' v1') });
      } else if (i === stage) p.stages.push({ state, opened_at: addDays(today, -14), due: addDays(today, dueOff), submitted_at: state !== 'open' ? addDays(today, -3) : undefined, cycles: pid === 'ME-2627-003' ? 1 : 0 });
      else p.stages.push({ state: 'locked', due: null, cycles: 0 });
    });
    S.projects.push(p);
    // logbook: one entry a week for the last six weeks, with deliberate gaps
    if (stage >= 2 && stage <= 9) for (let w = p.week - 5; w <= p.week; w++) {
      if (w < 1) continue; const at = addDays(today, -7 * (p.week - w) - 2); const last = w === p.week;
      if (pid === 'ME-2627-002' && w >= p.week - 1) continue; // two missing weeks -> amber
      S.logbook.push({ id: id('l'), pid, week: w, work: 'Progress on stage ' + stage + ' tasks; details in the attached notes.', hours: 12 + (w % 4), problems: w % 3 ? '' : 'Laboratory access was limited this week.', plan: 'Continue according to the Gantt chart.', state: last ? 'submitted' : 'signed', by: members[0], at, signed_by: last ? undefined : sup, signed_at: last ? undefined : addDays(at, w % 2 ? 2 : 5) });
    }
    S.risks.push({ id: id('r'), pid, risk: type === 'simulation' ? 'Software licence or computing time not available' : 'Delay in procurement of components', l: 3, i: 4, mitigation: 'Order early; agree an alternative with the supervisor.', status: 'open' },
      { id: id('r'), pid, risk: source === 'industry' ? 'Partner data delivered late or restricted' : 'Laboratory equipment unavailable', l: 3, i: 3, mitigation: 'Written request at Stage 2; fallback data set.', status: 'open' },
      { id: id('r'), pid, risk: 'Power cuts interrupt tests or simulation runs', l: 4, i: 2, mitigation: 'Checkpoint runs; schedule tests in the morning.', status: 'open' });
    S.meetings.push({ id: id('m'), pid, date: addDays(today, -6), attendees: 'Team, supervisor', decisions: 'Scope of the current stage confirmed.', actions: 'Team to submit the next deliverable before the deadline.', confirmed: true, by: sup });
    S.refs[pid] = stage > 3 ? 27 + (n % 9) : stage === 3 ? 14 : 0;
  }
  // current-stage uploads and special records
  const up = (pid, stage, kind, v = 1) => S.documents.push({ id: id('d'), pid, stage, kind, versions: Array.from({ length: v }, (_, i) => ({ v: i + 1, name: `${pid}_${kind}_v${i + 1}.pdf`, size: 900000, sha256: '', by: S.projects.find(p => p.id === pid).leader, at: addDays(today, -4 + i) })) });
  up('ME-2627-003', 7, 'draft_thesis', 2); up('ME-2627-004', 2, 'proposal'); up('ME-2627-004', 2, 'gantt'); up('ME-2627-004', 2, 'risk_register'); up('ME-2627-001', 5, 'test_records'); up('PE-2627-003', 8, 'similarity_report');
  S.gates.push({ id: id('g'), pid: 'ME-2627-003', stage: 7, decision: 'returned', by: 'sup2', role: 'supervisor', at: addDays(today, -12), comments: 'Chapter 4: add the uncertainty analysis for the daily yield measurements and correct the units in Table 4.2.', versions: ['draft_thesis v1'] });
  S.gates.push({ id: id('g'), pid: 'ME-2627-004', stage: 2, decision: 'endorsed', by: 'sup2', role: 'supervisor', at: addDays(today, -2), comments: '', versions: ['proposal v1', 'gantt v1', 'risk_register v1'] });
  S.similarity['PE-2627-003'] = { tool: 'Turnitin (library account)', overall: 24, single: 6, at: addDays(today, -1), judgment: '' };
  S.declarations['PE-2627-003'] = [{ user: 's13', ai: true, tools: 'Grammar checker only', purpose: 'Language editing', originality: true, at: addDays(today, -1) }];
  S.similarity['BME-2627-001'] = { tool: 'Turnitin (library account)', overall: 12, single: 3, at: addDays(today, -30), judgment: '' };
  S.similarity['BME-2526-004'] = { tool: 'Turnitin (library account)', overall: 9, single: 2, at: addDays(today, -300), judgment: '' };
  S.declarations['BME-2627-001'] = ['s15', 's16'].map(u => ({ user: u, ai: true, tools: 'none', purpose: '', originality: true, at: addDays(today, -30) }));
  S.ethics['BME-2627-001'] = { committee: 'Faculty research ethics committee', ref: 'REC-2026-031', at: addDays(today, -120), verified: true, verified_by: 'cooBME' };
  S.ethics['BME-2526-004'] = { committee: 'Faculty research ethics committee', ref: 'REC-2025-018', at: addDays(today, -420), verified: true, verified_by: 'cooBME' };
  // BME-2627-001: defense in 9 days, two of three committee scores submitted (blind scoring demo)
  S.committees['BME-2627-001'] = { members: [{ user: 'com1', kind: 'chair', conflict: false }, { user: 'com2', kind: 'examiner', conflict: false }, { user: 'ext1', kind: 'external', conflict: false }], approved: true, approved_by: 'hodBME' };
  S.slots['BME-2627-001'] = { date: addDays(today, 9), time: '10:00', room: 'Hall B-12', released_at: addDays(today, -1) };
  const sc = (pid, a, kind, v, state = 'submitted') => S.scores.push({ pid, assessor: a, kind, values: Object.fromEntries(CRITERIA.map((c, i) => [c.id, v[i]])), state, at: today });
  sc('BME-2627-001', 'com1', 'committee', [82, 78, 85, 80, 88]); sc('BME-2627-001', 'com2', 'committee', [74, 70, 80, 72, 85]);
  // BME-2526-004: finished last year, paper under review
  S.committees['BME-2526-004'] = { members: [{ user: 'com1', kind: 'chair', conflict: false }, { user: 'com2', kind: 'examiner', conflict: false }, { user: 'ext1', kind: 'external', conflict: false }], approved: true, approved_by: 'hodBME' };
  sc('BME-2526-004', 'com1', 'committee', [88, 86, 90, 84, 90]); sc('BME-2526-004', 'com2', 'committee', [85, 82, 86, 80, 88]); sc('BME-2526-004', 'ext1', 'committee', [86, 88, 84, 82, 86]); sc('BME-2526-004', 'sup5', 'supervisor', [90, 88, 88, 86, 92]);
  S.grades['BME-2526-004'] = { committee: 85.7, supervisor: 89.0, final: 87.0, decision: 'minor', released: true, at: addDays(today, -260) };
  S.corrections['BME-2526-004'] = [{ id: 'k1', text: 'Add calibration curve of the pressure sensors to Appendix B.', severity: 'minor', verified: true, by: 'sup5' }];
  S.archive['BME-2526-004'] = { no: 'UOT-ENG-BME-GP-TH-2526-004', abstract_en: 'A low-cost cushion with a 6 x 6 array of force-sensitive resistors was designed and tested to warn wheelchair users of sustained pressure.', abstract_ar: 'صُممت واختُبرت وسادة منخفضة التكلفة بمصفوفة حساسات قوة 6 × 6 لتنبيه مستخدمي الكراسي المتحركة عند استمرار الضغط.', keywords: 'pressure ulcer; force-sensitive resistor; wheelchair; medical device risk management' };
  S.papers['BME-2526-004'] = { title: 'A low-cost sensor-array cushion for pressure-ulcer prevention: design and bench evaluation', venue: 'Target journal to be confirmed by the supervisor', vtype: 'journal', indexing: 'Scopus', verified: true, apc: '0', weeks: '12', state: 'under_review', novelty: 70, doi: '',
    authors: [{ user: 's19', order: 1, credit: ['Investigation', 'Software', 'Writing – original draft'], agreed: true }, { user: 's20', order: 2, credit: ['Methodology', 'Validation', 'Visualization'], agreed: true }, { user: 'sup5', order: 3, credit: ['Conceptualization', 'Supervision', 'Writing – review & editing'], agreed: true }],
    events: [{ state: 'drafting', at: addDays(today, -230) }, { state: 'internal_review', at: addDays(today, -180) }, { state: 'submitted', at: addDays(today, -150) }, { state: 'under_review', at: addDays(today, -140) }] };
  // title bank
  const T = (dept, en, ar, source, partner, state, by, type = 'design', ethics = false) => S.titles.push({ id: id('t'), dept, title_en: en, title_ar: ar, summary: 'Problem, objectives and required resources are described in form UOT-ENG-GP-F01.', source, partner, state, by, at: addDays(today, -40), type, ethics, so: [1, 2, 6] });
  T('ME', 'Waste-heat recovery from a diesel generator exhaust', 'استرجاع الحرارة المهدورة من عادم مولد ديزل', 'academic', '', 'bank', 'sup1');
  T('ME', 'Design of a low-cost wind tunnel for teaching', 'تصميم نفق هوائي منخفض التكلفة لأغراض التدريس', 'academic', '', 'bank', 'sup2');
  T('ME', 'Energy audit of a fuel distribution depot', 'تدقيق طاقي لمستودع توزيع وقود', 'industry', 'Brega', 'submitted', 'cooME', 'field');
  T('PE', 'Decline curve analysis of a mature oil field', 'تحليل منحنيات الانحدار لحقل نفطي ناضج', 'industry', 'NOC operating company', 'bank', 'sup3', 'simulation');
  T('PE', 'Drilling fluid optimization for shale sections', 'تحسين سوائل الحفر لمقاطع الطَّفل', 'academic', '', 'screened', 'sup4', 'experimental');
  T('BME', 'Gait analysis using wearable inertial sensors', 'تحليل المشي باستخدام حساسات قصور ذاتي قابلة للارتداء', 'academic', '', 'bank', 'sup6', 'design', true);
  T('BME', 'Maintenance tracking system for hospital infusion pumps', 'نظام لمتابعة صيانة مضخات التسريب في المستشفى', 'industry', 'Teaching hospital', 'submitted', 'cooBME', 'software');
  S.comments.push({ id: id('c'), pid: 'ME-2627-001', by: 'sup1', at: addDays(today, -3), body: 'Please record the generator temperature at 5-minute intervals and attach the raw data file to the test record.' });
  S.notifications.push({ id: id('n'), to: 's1', key: 'new_comment', pid: 'ME-2627-001', extra: '', at: addDays(today, -3), read: false, channel: 'email+telegram', state: 'queued_demo' });
  S.seq = 5000;
  return S;
}
