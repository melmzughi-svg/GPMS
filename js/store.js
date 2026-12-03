// GPMS business rules and state. No DOM access here, so the rules can be tested in Node.
export const DEMO_TODAY = '2027-03-14';
export const ROLES = ['student','leader','supervisor','cosupervisor','coordinator','committee','external','hod','quality','admin','dean'];
// approver = accountable role for the gate; pre = role that must endorse first (two-step gates)
export const STAGES = [
  { no: 0, w: 2, approver: 'hod', docs: [] },
  { no: 1, w: 3, approver: 'hod', docs: [] },
  { no: 2, w: 10, approver: 'coordinator', pre: 'supervisor', docs: ['proposal', 'gantt', 'risk_register'] },
  { no: 3, w: 10, approver: 'supervisor', docs: ['literature_review', 'references'] },
  { no: 4, w: 15, approver: 'supervisor', docs: ['method_record', 'dept_checklist'] },
  { no: 5, w: 20, approver: 'supervisor', docs: ['test_records'] },
  { no: 6, w: 10, approver: 'supervisor', docs: ['results_chapter'] },
  { no: 7, w: 10, approver: 'supervisor', docs: ['draft_thesis'] },
  { no: 8, w: 3, approver: 'coordinator', pre: 'supervisor', docs: ['similarity_report'] },
  { no: 9, w: 5, approver: 'coordinator', pre: 'supervisor', docs: ['final_thesis', 'format_checklist'] },
  { no: 10, w: 7, approver: 'chair', docs: [] },
  { no: 11, w: 5, approver: 'coordinator', pre: 'supervisor', docs: ['corrected_thesis', 'approval_page'] },
  { no: 12, w: 0, approver: 'supervisor', docs: [] },
];
export const CHECK_COUNT = [5, 3, 6, 3, 5, 3, 4, 3, 2, 3, 4, 4, 3];
export const CRITERIA = [
  { id: 'report', w: 30, so: [3, 4] }, { id: 'depth', w: 25, so: [1, 2, 6] }, { id: 'presentation', w: 15, so: [3] },
  { id: 'qa', w: 15, so: [1, 7] }, { id: 'teamwork', w: 15, so: [5] },
];
export const CREDIT = ['Conceptualization','Data curation','Formal analysis','Funding acquisition','Investigation','Methodology','Project administration','Resources','Software','Supervision','Validation','Visualization','Writing – original draft','Writing – review & editing'];
export const PAPER_STATES = ['drafting','internal_review','submitted','under_review','revision','accepted','rejected','published'];
export const DEFAULT_SETTINGS = { supShare: 40, comShare: 60, simOverall: 20, simSingle: 5, loadLimit: 5, minSources: 25, reviewDays: 10, moderation: 15, amberDays: 7, redDays: 14 };

let S = null; let persist = () => {};
export class RuleError extends Error { constructor(code, info) { super(code); this.code = code; this.info = info; } }
const fail = (c, i) => { throw new RuleError(c, i); };

export function init(state, saver) { S = state; if (saver) persist = saver; return S; }
export const state = () => S;
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const diffDays = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
// Libyan working week: Sunday to Thursday
export function workingDays(from, to) { let n = 0; for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) { const wd = new Date(d + 'T00:00:00Z').getUTCDay(); if (wd !== 5 && wd !== 6) n++; } return n; }
const uid = p => p + '_' + (S.seq = (S.seq || 0) + 1);
export const user = id => S.users.find(u => u.id === id);
export const me = () => user(S.userId);
export const proj = id => S.projects.find(p => p.id === id) || fail('no_project');
export const stageOf = (p, n = p.stage) => p.stages[n];

export function audit(action, object, detail = '') {
  const u = me();
  S.audit.push({ id: uid('a'), at: S.today + ' ' + new Date().toISOString().slice(11, 19), user: u ? u.id : 'system', role: u ? u.primary : 'system', action, object, detail: String(detail) });
}
function done(action, object, detail) { audit(action, object, detail); persist(S); }
export function notify(to, key, pid, extra = '') {
  [].concat(to).filter(Boolean).forEach(t => S.notifications.push({ id: uid('n'), to: t, key, pid, extra, at: S.today, read: false, channel: 'email+telegram', state: 'queued_demo' }));
}

// ---------- roles and visibility ----------
export function rolesOn(u, p) {
  const r = [];
  if (p.members.includes(u.id)) r.push(p.leader === u.id ? 'leader' : 'student');
  if (p.supervisor === u.id) r.push('supervisor');
  if (p.cosup === u.id) r.push('cosupervisor');
  for (const x of u.roles) {
    if ((x.role === 'coordinator' || x.role === 'hod') && x.dept === p.dept) r.push(x.role);
    if (x.role === 'quality' && !p.confidential) r.push('quality');
  }
  const c = S.committees[p.id];
  if (c) { const m = c.members.find(m => m.user === u.id && !m.conflict); if (m) { r.push(m.kind === 'external' ? 'external' : 'committee'); if (m.kind === 'chair') r.push('chair'); } }
  return r;
}
export const canSee = (u, p) => rolesOn(u, p).length > 0;
export const visibleProjects = (u = me()) => S.projects.filter(p => canSee(u, p));
export const hasRole = (u, role, dept) => u.roles.some(x => x.role === role && (!dept || !x.dept || x.dept === dept));
const need = (p, ...roles) => { const r = rolesOn(me(), p); if (!roles.some(x => r.includes(x))) fail('forbidden', roles); };
export const progress = p => p.stages.reduce((s, st, i) => s + (st.state === 'approved' ? STAGES[i].w : 0), 0);

// ---------- documents ----------
export const docsOf = (pid, stage) => S.documents.filter(d => d.pid === pid && (stage === undefined || d.stage === stage));
export function uploadDocument(pid, stage, kind, file) {
  const p = proj(pid); need(p, 'student', 'leader', 'supervisor');
  let d = S.documents.find(x => x.pid === pid && x.stage === stage && x.kind === kind);
  if (!d) { d = { id: uid('d'), pid, stage, kind, versions: [] }; S.documents.push(d); }
  d.versions.push({ v: d.versions.length + 1, name: file.name, size: file.size || 0, sha256: file.sha256 || '', by: S.userId, at: S.today });
  done('upload', pid, `${kind} v${d.versions.length} ${file.name}`); return d;
}
export const missingDocs = (p, n = p.stage) => STAGES[n].docs.filter(k => !S.documents.some(d => d.pid === p.id && d.stage === n && d.kind === k && d.versions.length));

// ---------- stage gates ----------
export function submitStage(pid) {
  const p = proj(pid), st = stageOf(p); need(p, 'leader', 'student');
  if (st.state !== 'open') fail('not_open');
  if ([10, 12].includes(p.stage)) fail('no_submission_at_stage');
  const miss = missingDocs(p); if (miss.length) fail('missing_docs', miss);
  if (p.stage === 8) {
    if (!S.similarity[pid]) fail('similarity_missing');
    const unsigned = p.members.filter(m => !(S.declarations[pid] || []).some(d => d.user === m && d.ai && d.originality));
    if (unsigned.length) fail('declarations_missing', unsigned);
  }
  if (p.stage === 11) {
    if ((S.corrections[pid] || []).some(c => !c.verified)) fail('corrections_open');
    const a = S.archive[pid]; if (!a || !a.abstract_en || !a.abstract_ar || !a.keywords) fail('archive_incomplete');
  }
  st.state = 'submitted'; st.submitted_at = S.today;
  notify(p.supervisor, 'review_requested', pid, p.stage); done('submit_stage', pid, 'stage ' + p.stage);
}
export function requiredReviewer(p) { const st = stageOf(p), def = STAGES[p.stage]; if (st.state === 'submitted') return def.pre || def.approver; if (st.state === 'endorsed') return def.approver; return null; }
export function reviewStage(pid, { decision, comments = '', ticks = [], judgment = '', minute = '' }) {
  const p = proj(pid), n = p.stage, st = stageOf(p), def = STAGES[n];
  const role = requiredReviewer(p); if (!role) fail('nothing_to_review');
  need(p, role);
  if (!['approved', 'conditions', 'returned', 'rejected'].includes(decision)) fail('bad_decision');
  const approving = decision === 'approved' || decision === 'conditions';
  if (approving) {
    if (ticks.length < CHECK_COUNT[n] || ticks.slice(0, CHECK_COUNT[n]).some(t => !t)) fail('checklist_incomplete');
    if (n === 1 && !minute.trim()) fail('minute_required');
    if (n === 4 && p.ethics && !(S.ethics[pid] && S.ethics[pid].verified)) fail('ethics_missing');
    if (n === 8) { const s = S.similarity[pid]; if (s && (s.overall > S.settings.simOverall || s.single > S.settings.simSingle) && !(judgment || s.judgment || '').trim()) fail('judgment_required'); if (judgment) s.judgment = judgment; }
    if (decision === 'conditions' && !comments.trim()) fail('conditions_need_comment');
  } else if (!comments.trim()) fail('comment_required');
  const rec = { id: uid('g'), pid, stage: n, decision, by: S.userId, role, at: S.today, comments, minute, versions: docsOf(pid, n).map(d => `${d.kind} v${d.versions.length}`) };
  if (approving && def.pre && st.state === 'submitted') {
    rec.decision = 'endorsed'; st.state = 'endorsed'; S.gates.push(rec);
    notify(S.users.filter(u => hasRole(u, 'coordinator', p.dept)).map(u => u.id), 'gate_endorsed', pid, n);
    return done('endorse_gate', pid, 'stage ' + n);
  }
  S.gates.push(rec);
  if (approving) {
    st.state = 'approved'; st.closed_at = S.today;
    if (n === 11 && S.grades[pid]) S.grades[pid].released = true;
    if (n < 12) { p.stage = n + 1; const nx = p.stages[n + 1]; nx.state = 'open'; nx.opened_at = S.today; if (!nx.due) nx.due = addDays(S.today, 28); if (n + 1 === 12 && !S.papers[pid]) S.papers[pid] = newPaper(p); }
    notify(p.members, 'gate_approved', pid, n);
  } else if (decision === 'returned') { st.state = 'open'; st.cycles = (st.cycles || 0) + 1; notify(p.members, 'gate_returned', pid, n); }
  else { st.state = 'rejected'; notify(p.members, 'gate_rejected', pid, n); }
  refreshStatus(p); done('gate_' + decision, pid, 'stage ' + n);
}
export function grantException(pid, reason) { const p = proj(pid); need(p, 'coordinator'); if (!reason.trim()) fail('comment_required'); S.exceptions.push({ id: uid('x'), pid, stage: p.stage, reason, by: S.userId, at: S.today }); done('exception', pid, reason); }
export function extendDeadline(pid, days, reason) { const p = proj(pid); need(p, days > 14 ? 'hod' : 'coordinator', 'hod'); if (!reason.trim()) fail('comment_required'); const st = stageOf(p); st.original_due = st.original_due || st.due; st.due = addDays(st.due, days); refreshStatus(p); done('extend_deadline', pid, `${days}d ${reason}`); }

// ---------- titles and assignment ----------
export function similarTitles(text) { const w = t => new Set(t.toLowerCase().split(/[^a-z؀-ۿ]+/).filter(x => x.length > 3)); const a = w(text); return S.titles.concat(S.projects).filter(t => { const b = w((t.title_en || '') + ' ' + (t.title_ar || '')); let n = 0; a.forEach(x => b.has(x) && n++); return a.size && n / a.size >= 0.5; }); }
export function proposeTitle(t) { if (!t.title_en || !t.title_ar || !t.summary) fail('fields_required'); const row = { id: uid('t'), state: 'submitted', by: S.userId, at: S.today, ...t }; S.titles.push(row); done('propose_title', row.id, t.title_en); return row; }
export function decideTitle(id, stateTo) { const t = S.titles.find(x => x.id === id); const u = me(); if (!hasRole(u, 'coordinator', t.dept) && !hasRole(u, 'hod', t.dept)) fail('forbidden'); if (stateTo === 'bank' && !hasRole(u, 'hod', t.dept)) fail('forbidden', ['hod']); t.state = stateTo; done('title_' + stateTo, id, t.title_en); }
export const loadOf = supId => S.projects.filter(p => p.supervisor === supId && p.stage < 12).length;
export function assignProject({ titleId, leader, members, supervisor, override = '' }) {
  const t = S.titles.find(x => x.id === titleId); if (!t || t.state !== 'bank') fail('title_not_in_bank');
  if (!hasRole(me(), 'coordinator', t.dept)) fail('forbidden');
  const team = [leader, ...members.filter(m => m && m !== leader)]; if (team.length < 1 || team.length > 3) fail('team_size');
  if (team.some(m => S.projects.some(p => p.members.includes(m) && p.stage < 12))) fail('student_already_assigned');
  if (loadOf(supervisor) >= S.settings.loadLimit && !override.trim()) fail('load_limit', loadOf(supervisor));
  const no = S.projects.filter(p => p.dept === t.dept && p.year === S.year).length + 1;
  const p = { id: `${t.dept}-${S.year}-${String(no).padStart(3, '0')}`, dept: t.dept, year: S.year, title_en: t.title_en, title_ar: t.title_ar, type: t.type || 'design', source: t.source, partner: t.partner || '', ethics: !!t.ethics, confidential: false, leader, members: team, supervisor, cosup: null, stage: 1, status: 'green', so: t.so || [1, 2, 3],
    stages: STAGES.map(s => ({ state: s.no === 0 ? 'approved' : s.no === 1 ? 'submitted' : 'locked', due: null, cycles: 0 })) };
  p.stages[0].closed_at = S.today; p.stages[1].opened_at = S.today; p.stages[1].submitted_at = S.today; p.stages[1].due = addDays(S.today, 14);
  S.projects.push(p); t.state = 'assigned'; notify(S.users.filter(u => hasRole(u, 'hod', t.dept)).map(u => u.id), 'assignment_pending', p.id);
  done('assign_project', p.id, override ? 'load override: ' + override : ''); return p;
}

// ---------- logbook, meetings, risks, comments ----------
export function addLogbook(pid, e) { const p = proj(pid); need(p, 'student', 'leader'); if (!e.work) fail('fields_required'); const row = { id: e.id || uid('l'), pid, week: e.week, work: e.work, hours: +e.hours || 0, problems: e.problems || '', plan: e.plan || '', state: 'submitted', by: S.userId, at: e.at || S.today }; if (S.logbook.some(l => l.id === row.id)) return; S.logbook.push(row); notify(p.supervisor, 'logbook_to_sign', pid, row.week); done('logbook_add', pid, 'week ' + row.week); return row; }
export function signLogbook(id, ok, note = '') { const l = S.logbook.find(x => x.id === id), p = proj(l.pid); need(p, 'supervisor'); if (l.state !== 'submitted') fail('already_signed'); l.state = ok ? 'signed' : 'returned'; l.signed_by = S.userId; l.signed_at = S.today; l.note = note; done(ok ? 'logbook_sign' : 'logbook_return', l.pid, 'week ' + l.week); }
export function addMeeting(pid, m) { const p = proj(pid); need(p, 'student', 'leader', 'supervisor'); if (!m.decisions) fail('fields_required'); S.meetings.push({ id: uid('m'), pid, date: m.date || S.today, attendees: m.attendees || '', decisions: m.decisions, actions: m.actions || '', confirmed: rolesOn(me(), p).includes('supervisor'), by: S.userId }); done('meeting_add', pid); }
export function confirmMeeting(id) { const m = S.meetings.find(x => x.id === id); need(proj(m.pid), 'supervisor'); m.confirmed = true; done('meeting_confirm', m.pid); }
export function addRisk(pid, r) { const p = proj(pid); need(p, 'student', 'leader', 'supervisor'); if (!r.risk) fail('fields_required'); S.risks.push({ id: uid('r'), pid, risk: r.risk, l: +r.l || 3, i: +r.i || 3, mitigation: r.mitigation || '', status: 'open' }); done('risk_add', pid, r.risk); }
export function addComment(pid, body) { const p = proj(pid); if (!canSee(me(), p) || rolesOn(me(), p).every(r => r === 'quality')) fail('forbidden'); if (!body.trim()) fail('fields_required'); S.comments.push({ id: uid('c'), pid, by: S.userId, at: S.today, body }); notify([...p.members, p.supervisor].filter(x => x !== S.userId), 'new_comment', pid); done('comment', pid); }

// ---------- similarity, declarations, ethics ----------
export function recordSimilarity(pid, s) { const p = proj(pid); need(p, 'student', 'leader', 'supervisor'); if (!(s.overall >= 0) || !s.tool) fail('fields_required'); S.similarity[pid] = { tool: s.tool, overall: +s.overall, single: +s.single || 0, at: S.today, judgment: (S.similarity[pid] || {}).judgment || '' }; done('similarity', pid, s.overall + '%'); }
export function signDeclaration(pid, d) { const p = proj(pid); need(p, 'student', 'leader'); const list = S.declarations[pid] = S.declarations[pid] || []; const i = list.findIndex(x => x.user === S.userId); const row = { user: S.userId, ai: true, tools: d.tools || 'none', purpose: d.purpose || '', originality: true, at: S.today }; i < 0 ? list.push(row) : list[i] = row; done('declaration', pid, row.tools); }
export function recordEthics(pid, e) { const p = proj(pid); need(p, 'student', 'leader', 'supervisor'); if (!e.committee || !e.ref) fail('fields_required'); S.ethics[pid] = { committee: e.committee, ref: e.ref, at: S.today, verified: false }; done('ethics_upload', pid, e.ref); }
export function verifyEthics(pid) { const p = proj(pid); need(p, 'coordinator'); if (!S.ethics[pid]) fail('ethics_missing'); S.ethics[pid].verified = true; S.ethics[pid].verified_by = S.userId; done('ethics_verify', pid); }

// ---------- defense ----------
export function proposeCommittee(pid, members) { const p = proj(pid); need(p, 'coordinator'); if (members.length < 3 || members.filter(m => m.kind === 'chair').length !== 1) fail('committee_shape'); if (members.some(m => m.user === p.supervisor || p.members.includes(m.user))) fail('conflict_of_interest'); S.committees[pid] = { members: members.map(m => ({ ...m, conflict: false })), approved: false }; done('committee_propose', pid); }
export function approveCommittee(pid) { const p = proj(pid); need(p, 'hod'); S.committees[pid].approved = true; S.committees[pid].approved_by = S.userId; done('committee_approve', pid); }
export function declareConflict(pid) { const c = S.committees[pid]; const m = c && c.members.find(x => x.user === S.userId); if (!m) fail('forbidden'); m.conflict = true; done('conflict_declared', pid); }
export function scheduleDefense(pid, { date, time, room }) {
  const p = proj(pid); need(p, 'coordinator'); const c = S.committees[pid]; if (!c || !c.approved) fail('committee_not_approved');
  if (p.stages[9].state !== 'approved') fail('not_fit_for_defense');
  const people = id => [...(S.committees[id]?.members.map(m => m.user) || []), proj(id).supervisor];
  for (const [id, s] of Object.entries(S.slots)) if (id !== pid && s.date === date && s.time === time) { if (s.room === room) fail('room_clash', id); const both = people(id).filter(x => people(pid).includes(x)); if (both.length) fail('person_clash', both); }
  if (diffDays(date, S.today) < 7) fail('release_too_late');
  S.slots[pid] = { date, time, room, released_at: S.today };
  notify([...p.members, ...c.members.map(m => m.user)], 'defense_scheduled', pid, date); done('schedule_defense', pid, `${date} ${time} ${room}`);
}
export const weighted = v => CRITERIA.reduce((s, c) => s + c.w * (+v[c.id] || 0) / 100, 0);
export function saveScore(pid, values, submit) {
  const p = proj(pid), r = rolesOn(me(), p); const kind = r.includes('supervisor') ? 'supervisor' : (r.includes('committee') || r.includes('external')) ? 'committee' : fail('forbidden');
  if (p.stage !== 10) fail('not_at_defense');
  let s = S.scores.find(x => x.pid === pid && x.assessor === S.userId); if (s && s.state === 'submitted') fail('score_locked');
  if (!s) { s = { pid, assessor: S.userId, kind, values: {}, state: 'draft' }; S.scores.push(s); }
  s.values = values; if (submit) { if (CRITERIA.some(c => !(values[c.id] >= 0 && values[c.id] <= 100))) fail('scores_incomplete'); s.state = 'submitted'; s.at = S.today; }
  done(submit ? 'score_submit' : 'score_draft', pid);
}
export function scoreStatus(pid) {
  const c = S.committees[pid]; const mem = c ? c.members.filter(m => !m.conflict).map(m => m.user) : [];
  const sub = S.scores.filter(s => s.pid === pid && s.state === 'submitted'); const com = sub.filter(s => s.kind === 'committee' && mem.includes(s.assessor)); const sup = sub.find(s => s.kind === 'supervisor');
  const totals = com.map(s => weighted(s.values)); const all = mem.length > 0 && com.length === mem.length;
  const spread = totals.length ? Math.max(...totals) - Math.min(...totals) : 0;
  const comMean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : null; const supTotal = sup ? weighted(sup.values) : null;
  const final = all && sup ? +(comMean * S.settings.comShare / 100 + supTotal * S.settings.supShare / 100).toFixed(1) : null;
  return { members: mem, submitted: com.length, all, supDone: !!sup, totals, spread, needsModeration: all && spread > S.settings.moderation && !(c && c.moderated), comMean, supTotal, final };
}
// Blind scoring: other assessors' scores stay hidden until every member has submitted
export function visibleScores(pid, u = me()) { const st = scoreStatus(pid); return S.scores.filter(s => s.pid === pid && (s.assessor === u.id || (st.all && st.supDone))); }
export function moderate(pid, note) { const p = proj(pid); need(p, 'chair'); if (!note.trim()) fail('comment_required'); S.committees[pid].moderated = note; done('moderation', pid, note); }
export function decideDefense(pid, { decision, corrections = [] }) {
  const p = proj(pid); need(p, 'chair'); const st = scoreStatus(pid);
  if (!st.all || !st.supDone) fail('scores_incomplete'); if (st.needsModeration) fail('moderation_required');
  if (!['pass', 'minor', 'major', 'redefense'].includes(decision)) fail('bad_decision');
  if ((decision === 'minor' || decision === 'major') && !corrections.length) fail('corrections_required');
  S.grades[pid] = { committee: +st.comMean.toFixed(1), supervisor: +st.supTotal.toFixed(1), final: st.final, decision, released: false, at: S.today };
  S.corrections[pid] = corrections.map(t => ({ id: uid('k'), text: t, severity: decision, verified: false }));
  S.gates.push({ id: uid('g'), pid, stage: 10, decision, by: S.userId, role: 'chair', at: S.today, comments: '', versions: [] });
  const s10 = p.stages[10];
  if (decision === 'redefense') { s10.state = 'locked'; p.stage = 7; p.stages[7].state = p.stages[8].state = p.stages[9].state = 'locked'; p.stages[7].state = 'open'; p.stages[7].due = addDays(S.today, 60); delete S.slots[pid]; S.scores = S.scores.filter(s => s.pid !== pid); }
  else { s10.state = 'approved'; s10.closed_at = S.today; p.stage = 11; Object.assign(p.stages[11], { state: 'open', opened_at: S.today, due: addDays(S.today, decision === 'major' ? 30 : 14) }); }
  notify(p.members, 'defense_decision', pid, decision); done('defense_' + decision, pid, 'final ' + st.final);
}
export function verifyCorrection(pid, id) { const p = proj(pid); const c = S.corrections[pid].find(x => x.id === id); need(p, c.severity === 'major' ? 'chair' : 'supervisor', 'chair'); c.verified = true; c.by = S.userId; done('correction_verified', pid, c.text); }
export function saveArchive(pid, a) { const p = proj(pid); need(p, 'leader', 'student'); S.archive[pid] = { ...(S.archive[pid] || {}), ...a, no: `UOT-ENG-${p.dept}-GP-TH-${p.year}-${p.id.split('-')[2]}` }; done('archive_save', pid); }

// ---------- papers ----------
function newPaper(p) { return { title: p.title_en, venue: '', vtype: 'journal', indexing: '', verified: false, apc: '', weeks: '', state: 'drafting', novelty: 60, doi: '', authors: [...p.members, p.supervisor].map((u, i) => ({ user: u, order: i + 1, credit: [], agreed: false })), events: [{ state: 'drafting', at: S.today }] }; }
export function readiness(pid) {
  const pa = S.papers[pid]; const depth = S.scores.filter(s => s.pid === pid && s.kind === 'committee' && s.state === 'submitted').map(s => +s.values.depth || 0);
  const d = depth.length ? depth.reduce((a, b) => a + b, 0) / depth.length : 0; const sim = S.similarity[pid]; const refs = (S.refs[pid] || 0);
  const parts = { depth: d, novelty: pa ? pa.novelty : 0, data: docsOf(pid, 5).length ? 100 : 0, similarity: sim ? Math.max(0, 100 - sim.overall * 2.5) : 0, literature: Math.min(100, refs / S.settings.minSources * 100) };
  return { parts, score: Math.round(parts.depth * .35 + parts.novelty * .25 + parts.data * .15 + parts.similarity * .15 + parts.literature * .10) };
}
export function updatePaper(pid, patch) { const p = proj(pid); need(p, 'supervisor', 'leader', 'student'); Object.assign(S.papers[pid], patch); done('paper_update', pid, Object.keys(patch).join(',')); }
export function verifyIndexing(pid) { const p = proj(pid); need(p, 'supervisor'); if (!S.papers[pid].venue) fail('fields_required'); S.papers[pid].verified = true; done('indexing_verified', pid, S.papers[pid].venue); }
export function setCredit(pid, userId, roles) { const p = proj(pid); need(p, 'supervisor', 'leader', 'student'); const a = S.papers[pid].authors.find(x => x.user === userId); a.credit = roles; done('credit_set', pid, userId); }
export function agreeAuthorship(pid) { const a = S.papers[pid].authors.find(x => x.user === S.userId); if (!a) fail('forbidden'); a.agreed = true; done('authorship_agreed', pid); }
export function setPaperState(pid, st) {
  const p = proj(pid); need(p, 'supervisor'); const pa = S.papers[pid]; if (!PAPER_STATES.includes(st)) fail('bad_decision');
  if (PAPER_STATES.indexOf(st) >= 2) { if (!pa.verified) fail('indexing_not_verified'); if (pa.authors.some(a => !a.agreed)) fail('authorship_not_agreed'); if (pa.authors.some(a => !a.credit.length)) fail('credit_missing'); }
  if (st === 'published' && !pa.doi) fail('doi_required');
  pa.state = st; pa.events.push({ state: st, at: S.today }); done('paper_' + st, pid);
}

// ---------- status rules, reminders, escalation ----------
export function lateness(p) { const st = stageOf(p); if (p.stage >= 12 || !st.due || st.state === 'approved') return 0; return Math.max(0, diffDays(S.today, st.due)); }
export function logbookGap(p) { if (p.stage < 2 || p.stage > 9) return false; const weeks = S.logbook.filter(l => l.pid === p.id).map(l => l.week); const cur = p.week || 0; return cur >= 2 && !weeks.includes(cur) && !weeks.includes(cur - 1); }
export function reviewOverdue(p) { const st = stageOf(p); return (st.state === 'submitted' || st.state === 'endorsed') && st.submitted_at && workingDays(st.submitted_at, S.today) > S.settings.reviewDays; }
export function statusOf(p) { const late = lateness(p); const reasons = []; let s = 'green'; if (late > S.settings.amberDays) { s = 'amber'; reasons.push('late'); } if (logbookGap(p)) { if (s === 'green') s = 'amber'; reasons.push('logbook'); } if (reviewOverdue(p)) { if (s === 'green') s = 'amber'; reasons.push('review'); } if (late > S.settings.redDays) s = 'red'; return { status: s, late, reasons }; }
function refreshStatus(p) { const before = p.status, { status, late, reasons } = statusOf(p); p.status = status; p.reasons = reasons; if (status !== before && status !== 'green') { const level = late > 30 ? 'council' : status; const to = S.users.filter(u => hasRole(u, status === 'red' ? 'hod' : 'coordinator', p.dept)).map(u => u.id); to.forEach(t => S.escalations.push({ id: uid('e'), pid: p.id, level, reason: reasons.join('+'), to: t, at: S.today, ack: null })); notify([...to, p.supervisor], 'status_' + status, p.id, late); } }
export function runDailyJob() {
  for (const p of S.projects) { if (p.stage >= 12) continue; refreshStatus(p); const st = stageOf(p); if (st.due && st.state !== 'approved') { const d = diffDays(st.due, S.today); if ([7, 3, 1].includes(d)) notify(p.members, 'reminder', p.id, d); if (d === -1) notify(p.members, 'missed', p.id); } }
  audit('daily_job', 'system', S.today); persist(S);
}
export function advanceClock(days) { for (let i = 0; i < days; i++) { S.today = addDays(S.today, 1); if (new Date(S.today + 'T00:00:00Z').getUTCDay() === 0) S.projects.forEach(p => { if (p.stage >= 2 && p.stage <= 9) p.week = (p.week || 0) + 1; }); runDailyJob(); } }
export function ackEscalation(id) { const e = S.escalations.find(x => x.id === id); if (e.to !== S.userId) fail('forbidden'); e.ack = S.today; done('escalation_ack', e.pid); }

// ---------- KPIs ----------
export function kpis(dept) {
  const ps = S.projects.filter(p => !dept || p.dept === dept); const ids = new Set(ps.map(p => p.id)); const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  let on = 0, tot = 0; const rev = []; ps.forEach(p => p.stages.forEach((st, i) => { if (st.state === 'approved' && st.due && st.closed_at && i >= 2) { tot++; if (st.closed_at <= (st.original_due || st.due)) on++; } if (i === 7 && st.state === 'approved') rev.push(st.cycles || 0); }));
  const lb = S.logbook.filter(l => ids.has(l.pid)); const signedInTime = lb.filter(l => l.state === 'signed' && diffDays(l.signed_at, l.at) <= 7).length;
  const sims = Object.entries(S.similarity).filter(([k]) => ids.has(k)).map(([, v]) => v.overall);
  const sub = S.scores.filter(s => ids.has(s.pid) && s.kind === 'committee' && s.state === 'submitted' && S.grades[s.pid]);
  const rubric = Object.fromEntries(CRITERIA.map(c => [c.id, avg(sub.map(s => +s.values[c.id]))]));
  const so = {}; for (let k = 1; k <= 7; k++) { const cs = CRITERIA.filter(c => c.so.includes(k)); so[k] = avg(sub.flatMap(s => cs.map(c => +s.values[c.id]))); }
  const papers = Object.entries(S.papers).filter(([k]) => ids.has(k)).map(([, v]) => v);
  return { projects: ps.length, green: ps.filter(p => p.status === 'green').length, amber: ps.filter(p => p.status === 'amber').length, red: ps.filter(p => p.status === 'red').length,
    onTime: pct(on, tot), revisionCycles: avg(rev), logbook: pct(signedInTime, lb.length), simMean: avg(sims), simMax: sims.length ? Math.max(...sims) : null, rubric, so,
    papersSubmitted: papers.filter(p => PAPER_STATES.indexOf(p.state) >= 2).length, papersAccepted: papers.filter(p => ['accepted', 'published'].includes(p.state)).length, industry: pct(ps.filter(p => p.source === 'industry').length, ps.length) };
}
export function setSetting(k, v) { const u = me(); if (!hasRole(u, 'quality') && !hasRole(u, 'admin')) fail('forbidden'); S.settings[k] = +v; done('setting', k, v); }
export function switchUser(id) { S.userId = id; persist(S); }
export function setLang(l) { S.lang = l; persist(S); }
