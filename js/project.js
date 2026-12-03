// Project workspace: nine tabs, each shows only what the signed-in role may see or do.
import * as S from './store.js';
import { CHECKS } from './i18n.js';
import { L, t, esc, nm, title, stName, docName, fd, n1, badge, rag, stateBadge, roleName, deptName, bar, hbar, opt, field, select, empty } from './ui.js';

export const TABS = ['overview', 'stages', 'documents', 'logbook', 'meetings', 'plan', 'comments', 'defense', 'paper'];
const YEAR_START = '2026-10-04', PLAN_END = [0, 2, 6, 12, 18, 26, 29, 33, 34, 35, 38, 42, 52];

export function tasksFor(p, u = S.me()) {
  const R = S.rolesOn(u, p), st = S.stageOf(p), out = [], team = R.includes('leader') || R.includes('student');
  const add = (text, tab) => out.push({ text, tab });
  if (team) {
    if (st.state === 'open' && ![10, 12].includes(p.stage)) {
      S.missingDocs(p).forEach(k => add(`${t('upload')}: ${docName(k)}`, 'stages'));
      if (p.stage === 8) { if (!S.state().similarity[p.id]) add(t('similarity'), 'documents'); if (!(S.state().declarations[p.id] || []).some(d => d.user === u.id)) add(t('signDecl'), 'documents'); }
      if (p.stage === 11) { if ((S.state().corrections[p.id] || []).some(c => !c.verified)) add(t('corrections_open_task'), 'defense'); const a = S.state().archive[p.id]; if (!a || !a.abstract_ar) add(t('archive'), 'documents'); }
      if (!S.missingDocs(p).length) add(t('submit'), 'stages');
    }
    if (st.state === 'submitted' || st.state === 'endorsed') add(`${t('waitingFor')}: ${roleName(S.requiredReviewer(p))}`, 'stages');
    if (S.logbookGap(p) || (p.stage >= 2 && p.stage <= 9 && !S.state().logbook.some(l => l.pid === p.id && l.week === p.week))) add(t('addEntry'), 'logbook');
    if (p.ethics && !S.state().ethics[p.id]) add(t('ethics'), 'documents');
    if (p.stage === 10 && S.state().slots[p.id]) add(`${t('slot')}: ${fd(S.state().slots[p.id].date)} ${S.state().slots[p.id].time}`, 'defense');
    const pa = S.state().papers[p.id]; if (pa && pa.authors.some(a => a.user === u.id && !a.agreed)) add(t('agree'), 'paper');
  }
  if (R.includes(S.requiredReviewer(p))) add(`${t('review')}: ${stName(p.stage)}`, 'stages');
  if (R.includes('supervisor')) {
    const n = S.state().logbook.filter(l => l.pid === p.id && l.state === 'submitted').length; if (n) add(`${t('unsigned')}: ${n}`, 'logbook');
    if (p.stage === 10 && !S.state().scores.some(s => s.pid === p.id && s.assessor === u.id && s.state === 'submitted')) add(t('toScore'), 'defense');
  }
  if ((R.includes('committee') || R.includes('external')) && p.stage === 10 && !S.state().scores.some(s => s.pid === p.id && s.assessor === u.id && s.state === 'submitted')) add(t('toScore'), 'defense');
  if (R.includes('coordinator') && p.ethics && S.state().ethics[p.id] && !S.state().ethics[p.id].verified) add(`${t('verify')}: ${t('ethics')}`, 'documents');
  if (R.includes('hod') && S.state().committees[p.id] && !S.state().committees[p.id].approved) add(`${t('approve')}: ${t('committee')}`, 'defense');
  return out;
}
export const deadlineText = p => { const st = S.stageOf(p); if (!st.due || p.stage >= 12) return '–'; const d = S.diffDays(st.due, S.state().today); return `${fd(st.due)} <span class="${d < 0 ? 'badge red plain' : 'muted small'}">${Math.abs(d)} ${d < 0 ? t('late') : t('dueIn')}</span>`; };
export const steps = p => `<div class="steps" role="img" aria-label="${t('stage')} ${p.stage}/12">${p.stages.map(s => `<i class="${s.state}"></i>`).join('')}</div>`;

export function projectView(pid, tab, ctx) {
  const p = S.state().projects.find(x => x.id === pid), u = S.me();
  if (!p || !S.canSee(u, p)) return `<div class="card"><p>${t('noAccess')}</p></div>`;
  const R = S.rolesOn(u, p); if (!TABS.includes(tab)) tab = 'overview';
  const V = { overview, stages, documents, logbook, meetings, plan, comments, defense, paper }[tab];
  return `<div class="head"><h1>${title(p)}</h1><p><span class="ltr">${p.id}</span> · ${deptName(p.dept)} · ${R.map(roleName).join(L() === 'ar' ? '، ' : ', ')} ${p.confidential ? badge('red plain', t('confidential')) : ''} ${p.ethics ? badge('info plain', t('ethicsControlled')) : ''}</p></div>
  <nav class="tabs" aria-label="${t('myProject')}">${TABS.map(x => `<a href="#project-${p.id}-${x}" ${x === tab ? 'aria-current="page"' : ''}>${t(x)}</a>`).join('')}</nav>${V(p, R, u, ctx)}`;
}

function overview(p, R, u) {
  const st = S.stageOf(p), s = S.statusOf(p), tasks = tasksFor(p, u), last = S.state().gates.filter(g => g.pid === p.id && g.comments).slice(-1)[0];
  return `<div class="grid"><section class="card"><h2>${t('currentStage')}</h2><p><b>${p.stage}. ${stName(p.stage)}</b></p>${steps(p)}
    <div class="row spread small" style="margin-top:8px"><span>${stateBadge(st.state)} ${rag(p)}</span><span>${t('progress')}: <b class="num">${S.progress(p)}%</b></span></div>
    <p class="small" style="margin-top:8px">${t('nextDeadline')}: ${deadlineText(p)}</p>
    ${s.reasons.length ? `<p class="note amber" style="margin-top:8px">${t('reason')}: ${s.reasons.map(r => t('why_' + r)).join(' · ')}</p>` : ''}</section>
  <section class="card"><h2>${t('tasks')}</h2>${tasks.length ? `<ul class="list">${tasks.map(x => `<li><a href="#project-${p.id}-${x.tab}">${x.text}</a></li>`).join('')}</ul>` : empty()}</section></div>${progressPanel(p)}
  <div class="grid"><section class="card"><h2>${t('team')}</h2><ul class="list">${p.members.map(m => `<li>${nm(m)} ${m === p.leader ? badge('info plain', t('leader')) : ''}</li>`).join('')}<li><span class="muted small">${t('supervisor')}</span><br>${nm(p.supervisor)}</li>${p.cosup ? `<li><span class="muted small">${t('cosup')}</span><br>${nm(p.cosup)}</li>` : ''}</ul></section>
  <section class="card"><h2>${t('overview')}</h2><table><tbody>
    <tr><th>${t('titleEn')}</th><td dir="ltr">${esc(p.title_en)}</td></tr><tr><th>${t('titleAr')}</th><td dir="rtl">${esc(p.title_ar)}</td></tr>
    <tr><th>${t('type')}</th><td>${esc(p.type)}</td></tr><tr><th>${t('source')}</th><td>${t(p.source)}${p.partner ? ' · ' + esc(p.partner) : ''}</td></tr>
    <tr><th>${t('abet')}</th><td>${p.so.map(x => `<kbd>SO${x}</kbd>`).join(' ')}</td></tr></tbody></table></section></div>
  ${last ? `<section class="card"><h2>${t('feedback')}</h2><p class="small muted">${stName(last.stage)} · ${t(last.decision)} · ${nm(last.by)} · ${fd(last.at)}</p><p>${esc(last.comments)}</p></section>` : ''}`;
}

function docRows(p, n, canUp) {
  const defs = S.STAGES[n].docs; if (!defs.length) return '';
  return `<div><h3>${t('required')}</h3><ul class="list">${defs.map(k => { const d = S.docsOf(p.id, n).find(x => x.kind === k), v = d && d.versions[d.versions.length - 1];
    return `<li class="row spread"><span>${docName(k)}<br>${v ? `<span class="small muted"><span class="ltr">${esc(v.name)}</span> · ${t('version')} ${v.v} · ${fd(v.at)}</span>` : badge('red', t('missing'))}</span>${canUp ? `<label class="btn sm">${v ? t('uploadNew') : t('upload')}<input type="file" class="sr" data-upload data-pid="${p.id}" data-stage="${n}" data-kind="${k}"></label>` : ''}</li>`; }).join('')}</ul></div>`;
}
function stages(p, R) {
  const team = R.includes('leader') || R.includes('student'), reviewer = S.requiredReviewer(p), canReview = reviewer && R.includes(reviewer), G = S.state().gates.filter(g => g.pid === p.id);
  return p.stages.map((st, n) => {
    const cur = n === p.stage, checks = CHECKS[L()][n], hist = G.filter(g => g.stage === n);
    let body = '';
    if (st.state === 'locked') body = `<p class="muted small">${t('lockedMsg')}</p>`;
    else {
      body += `<p class="small muted">${st.opened_at ? fd(st.opened_at) + ' → ' : ''}${t('due')}: ${fd(st.due)}${st.original_due ? ` (${fd(st.original_due)})` : ''}${st.cycles ? ` · ${t('cycles')}: ${st.cycles}` : ''}${cur && st.state !== 'open' && reviewer ? ` · ${t('waitingFor')}: ${roleName(reviewer)}` : ''}</p>`;
      if (n === 10) body += `<p><a class="btn sm" href="#project-${p.id}-defense">${t('defense')}</a></p>`;
      if (n === 12) body += `<p><a class="btn sm" href="#project-${p.id}-paper">${t('paper')}</a></p>`;
      body += docRows(p, n, cur && st.state === 'open' && (team || R.includes('supervisor')));
      if (cur && canReview) {
        body += `<form class="box stack" data-form="review" data-pid="${p.id}"><h3>${t('review')} · ${roleName(reviewer)}</h3>
          ${checks.map((c, i) => `<label class="check"><input type="checkbox" name="tick${i}"><span>${esc(c)}</span></label>`).join('')}
          <div class="fields">${select('decision', t('decision'), ['approved', 'conditions', 'returned', 'rejected'].map(d => [d, t(d)]), 'approved')}
          ${n === 1 ? field('minute', t('minute'), { dir: 'ltr' }) : ''}${n === 8 ? field('judgment', t('judgment'), { area: 1, wide: 1, v: (S.state().similarity[p.id] || {}).judgment }) : ''}
          ${field('comments', t('commentsLbl'), { area: 1, wide: 1 })}</div><button class="btn primary">${t('record')}</button></form>`;
      } else body += `<div><h3>${t('checklist')}</h3><ul class="small">${checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>`;
      if (cur && team && st.state === 'open' && ![10, 12].includes(n)) body += `<p><button class="btn primary" data-act="submitStage" data-pid="${p.id}">${t('submit')}</button></p>`;
      if (cur && (R.includes('coordinator') || R.includes('hod')) && n < 12) body += `<form class="box fields" data-form="extend" data-pid="${p.id}">${field('days', t('extend'), { type: 'number', min: 1, max: 60, v: 7 })}${field('reason', t('reason'), { req: 1 })}<div><label>&nbsp;</label><button class="btn">${t('save')}</button></div></form>`;
      if (hist.length) body += `<div><h3>${t('history')}</h3><ul class="list small">${hist.map(g => `<li>${badge({ approved: 'green', conditions: 'green', endorsed: 'info', returned: 'amber', rejected: 'red', pass: 'green', minor: 'green', major: 'amber', redefense: 'red' }[g.decision] || '', t(g.decision))} ${nm(g.by)} (${roleName(g.role)}) · ${fd(g.at)}${g.minute ? ` · ${t('minute')}: <span class="ltr">${esc(g.minute)}</span>` : ''}${g.versions && g.versions.length ? `<br><span class="muted ltr">${esc(g.versions.join(', '))}</span>` : ''}${g.comments ? `<br>${esc(g.comments)}` : ''}</li>`).join('')}</ul></div>`;
    }
    return `<details class="stage ${cur ? 'cur' : ''}" ${cur ? 'open' : ''}><summary><span class="no">${n}</span><b>${stName(n)}</b>${stateBadge(st.state)}<span class="small muted">${S.STAGES[n].w}%</span></summary><div class="body">${body}</div></details>`;
  }).join('');
}

function documents(p, R, u) {
  const D = S.docsOf(p.id), X = S.state(), team = R.includes('leader') || R.includes('student'), sup = R.includes('supervisor');
  let h = `<section class="card"><h2>${t('documents')}</h2><p class="note small">${t('noFileKept')}</p>${D.length ? `<div class="tablewrap"><table><thead><tr><th>${t('stage')}</th><th>${t('title')}</th><th>${t('version')}</th><th>${t('date')}</th><th>${t('by')}</th><th>SHA-256</th></tr></thead><tbody>${D.flatMap(d => d.versions.map(v => `<tr><td class="n">${d.stage}</td><td>${docName(d.kind)}<br><span class="small muted ltr">${esc(v.name)}</span></td><td class="n">${v.v}</td><td class="nowrap">${fd(v.at)}</td><td>${nm(v.by)}</td><td><span class="ltr small muted">${esc((v.sha256 || '–').slice(0, 12))}</span></td></tr>`)).join('')}</tbody></table></div>` : empty()}</section>`;
  if (p.ethics) { const e = X.ethics[p.id];
    h += `<section class="card"><h2>${t('ethics')}</h2><p class="note small">${t('ethicsNeeded')}</p>${e ? `<p style="margin-top:8px">${esc(e.committee)} · <span class="ltr">${esc(e.ref)}</span> · ${fd(e.at)} ${e.verified ? badge('green', t('verified')) : badge('amber', t('notVerified'))}</p>${!e.verified && R.includes('coordinator') ? `<p style="margin-top:8px"><button class="btn primary" data-act="verifyEthics" data-pid="${p.id}">${t('verify')}</button></p>` : ''}` : ''}
      ${(team || sup) && !(e && e.verified) ? `<form class="box fields" style="margin-top:10px" data-form="ethics" data-pid="${p.id}">${field('committee', t('committeeName'), { req: 1 })}${field('ref', t('refNo'), { req: 1, dir: 'ltr' })}<div><label>&nbsp;</label><button class="btn">${t('save')}</button></div></form>` : ''}</section>`; }
  if (p.stage >= 7) { const s = X.similarity[p.id], over = s && (s.overall > X.settings.simOverall || s.single > X.settings.simSingle), decl = X.declarations[p.id] || [];
    h += `<section class="card"><h2>${t('similarity')}</h2>${s ? `<p>${esc(s.tool)} · ${t('overall')}: <b class="num">${s.overall}</b> · ${t('single')}: <b class="num">${s.single}</b> · ${t('threshold')}: <span class="num">${X.settings.simOverall} / ${X.settings.simSingle}</span> · ${fd(s.at)}</p>${over ? `<p class="note ${s.judgment ? 'green' : 'amber'}" style="margin-top:8px">${s.judgment ? `${t('judgment')}: ${esc(s.judgment)}` : t('overThreshold')}</p>` : ''}` : empty()}
      ${(team || sup) && p.stage === 8 ? `<form class="box fields" style="margin-top:10px" data-form="similarity" data-pid="${p.id}">${field('tool', t('tool'), { req: 1, v: s && s.tool })}${field('overall', t('overall'), { type: 'number', min: 0, max: 100, step: '0.1', req: 1, v: s && s.overall })}${field('single', t('single'), { type: 'number', min: 0, max: 100, step: '0.1', v: s && s.single })}<div><label>&nbsp;</label><button class="btn">${t('save')}</button></div></form>` : ''}</section>
    <section class="card"><h2>${t('declarations')}</h2><ul class="list">${p.members.map(m => { const d = decl.find(x => x.user === m); return `<li>${nm(m)} ${d ? badge('green', t('signed')) + ` <span class="small muted">${fd(d.at)} · ${esc(d.tools)}${d.purpose ? ' · ' + esc(d.purpose) : ''}</span>` : badge('amber', t('notSigned'))}</li>`; }).join('')}</ul>
      ${team && p.stage === 8 && !decl.some(d => d.user === u.id) ? `<form class="box stack" data-form="declare" data-pid="${p.id}"><div class="fields">${field('tools', t('aiTools'), { req: 1 })}${field('purpose', t('aiPurpose'))}</div><label class="check"><input type="checkbox" required><span>${t('declText')}</span></label><button class="btn primary">${t('signDecl')}</button></form>` : ''}</section>`; }
  if (p.stage >= 11) { const a = X.archive[p.id] || {};
    h += `<section class="card"><h2>${t('archive')}</h2>${a.no ? `<p>${t('archiveNo')}: <kbd>${esc(a.no)}</kbd></p>` : ''}${team && p.stage === 11 ? `<form class="stack" style="margin-top:8px" data-form="archive" data-pid="${p.id}"><div class="fields">${field('abstract_en', t('abstractEn'), { area: 1, wide: 1, dir: 'ltr', v: a.abstract_en })}${field('abstract_ar', t('abstractAr'), { area: 1, wide: 1, dir: 'rtl', v: a.abstract_ar })}${field('keywords', t('keywords'), { wide: 1, v: a.keywords })}</div><button class="btn">${t('save')}</button></form>` : `<p class="small" dir="ltr" style="margin-top:8px">${esc(a.abstract_en || '')}</p><p class="small" dir="rtl" style="margin-top:8px">${esc(a.abstract_ar || '')}</p><p class="small muted" style="margin-top:8px">${esc(a.keywords || '')}</p>`}</section>`; }
  return h;
}

function logbook(p, R, u, ctx) {
  const team = R.includes('leader') || R.includes('student'), rows = S.state().logbook.filter(l => l.pid === p.id).sort((a, b) => b.week - a.week), pend = ctx.outbox.filter(o => o.pid === p.id), draft = ctx.draft('log_' + p.id);
  return `${team && p.stage >= 2 && p.stage <= 9 ? `<form class="card stack" data-form="logbook" data-pid="${p.id}" data-draft="log_${p.id}"><h2>${t('addEntry')}</h2><div class="fields">${field('week', t('week'), { type: 'number', min: 1, max: 52, v: draft.week || p.week || 1 })}${field('hours', t('hours'), { type: 'number', min: 0, max: 80, v: draft.hours || '' })}${field('work', t('work'), { area: 1, wide: 1, req: 1, v: draft.work })}${field('problems', t('problems'), { area: 1, wide: 1, v: draft.problems })}${field('plan', t('planNext'), { area: 1, wide: 1, v: draft.plan })}</div><div class="row"><button class="btn primary">${t('send')}</button><span class="small muted">${draft.work ? t('draftSaved') : ''}</span></div></form>` : ''}
  <section class="card"><h2>${t('logbook')}</h2>${pend.map(o => `<div class="note amber" style="margin-bottom:8px">${t('week')} ${esc(o.week)} · ${t('pendingSync')}</div>`).join('')}${rows.length ? `<ul class="list">${rows.map(l => `<li><div class="row spread"><b>${t('week')} ${l.week}</b><span>${badge(l.state === 'signed' ? 'green' : l.state === 'returned' ? 'red' : 'amber', l.state === 'signed' ? t('signed') : l.state === 'returned' ? t('returned') : t('awaiting'))}</span></div><p class="small muted">${nm(l.by)} · ${fd(l.at)} · ${l.hours} ${t('hours')}${l.signed_at ? ` · ${t('signed')}: ${fd(l.signed_at)}` : ''}</p><p>${esc(l.work)}</p>${l.problems ? `<p class="small"><b>${t('problems')}:</b> ${esc(l.problems)}</p>` : ''}${l.plan ? `<p class="small"><b>${t('planNext')}:</b> ${esc(l.plan)}</p>` : ''}${l.note ? `<p class="small note">${esc(l.note)}</p>` : ''}${l.state === 'submitted' && R.includes('supervisor') ? `<div class="row" style="margin-top:6px"><button class="btn sm primary" data-act="signLog" data-id="${l.id}" data-ok="1">${t('sign')}</button><button class="btn sm" data-act="signLog" data-id="${l.id}" data-ok="">${t('returnIt')}</button></div>` : ''}</li>`).join('')}</ul>` : empty()}</section>`;
}

function meetings(p, R) {
  const can = R.some(r => ['leader', 'student', 'supervisor'].includes(r)), rows = S.state().meetings.filter(m => m.pid === p.id).sort((a, b) => b.date.localeCompare(a.date));
  return `${can ? `<form class="card stack" data-form="meeting" data-pid="${p.id}"><h2>${t('addMeeting')}</h2><div class="fields">${field('date', t('date'), { type: 'date', v: S.state().today })}${field('attendees', t('attendees'))}${field('decisions', t('decisions'), { area: 1, wide: 1, req: 1 })}${field('actions', t('actions'), { area: 1, wide: 1 })}</div><button class="btn primary">${t('save')}</button></form>` : ''}
  <section class="card"><h2>${t('meetings')}</h2>${rows.length ? `<ul class="list">${rows.map(m => `<li><div class="row spread"><b>${fd(m.date)}</b>${m.confirmed ? badge('green', t('confirmed')) : R.includes('supervisor') ? `<button class="btn sm" data-act="confirmMeeting" data-id="${m.id}">${t('confirm')}</button>` : badge('amber', t('awaiting'))}</div><p class="small muted">${esc(m.attendees)}</p><p><b>${t('decisions')}:</b> ${esc(m.decisions)}</p>${m.actions ? `<p><b>${t('actions')}:</b> ${esc(m.actions)}</p>` : ''}</li>`).join('')}</ul>` : empty()}</section>`;
}

function plan(p, R) {
  const X = S.state(), wk = Math.max(0, Math.min(52, S.diffDays(X.today, YEAR_START) / 7)), can = R.some(r => ['leader', 'student', 'supervisor'].includes(r)), risks = X.risks.filter(r => r.pid === p.id);
  const cur = p.year === X.year;
  return `<section class="card"><h2>${t('timeline')} <small>${t('week')} 1 = ${fd(YEAR_START)}</small></h2><div class="gantt">${p.stages.slice(1, 12).map((st, k) => { const n = k + 1, a = PLAN_END[n - 1], b = PLAN_END[n]; return `<div class="g"><span>${n}. ${stName(n)}</span><div class="track"><i class="${st.state}" style="inset-inline-start:${a / 42 * 100}%;width:${(b - a) / 42 * 100}%"></i>${cur && wk <= 42 ? `<u style="inset-inline-start:${wk / 42 * 100}%"></u>` : ''}</div></div>`; }).join('')}</div>
    <p class="small muted" style="margin-top:8px">${t('s_approved')} ${badge('green', '')} ${t('s_open')} ${badge('info', '')} · ${t('today')}: ${fd(X.today)} · ${t('nextDeadline')}: ${deadlineText(p)}</p></section>
  <section class="card"><h2>${t('risk')}</h2>${risks.length ? `<div class="tablewrap"><table><thead><tr><th>${t('risk')}</th><th class="n">${t('likelihood')}</th><th class="n">${t('impact')}</th><th class="n">${t('score')}</th><th>${t('mitigation')}</th></tr></thead><tbody>${risks.map(r => `<tr><td>${esc(r.risk)}</td><td class="n">${r.l}</td><td class="n">${r.i}</td><td class="n">${badge(r.l * r.i >= 12 ? 'red plain' : r.l * r.i >= 6 ? 'amber plain' : 'green plain', r.l * r.i)}</td><td>${esc(r.mitigation)}</td></tr>`).join('')}</tbody></table></div>` : empty()}
    ${can ? `<form class="box fields" style="margin-top:10px" data-form="risk" data-pid="${p.id}">${field('risk', t('risk'), { req: 1, wide: 1 })}${field('l', t('likelihood') + ' (1-5)', { type: 'number', min: 1, max: 5, v: 3 })}${field('i', t('impact') + ' (1-5)', { type: 'number', min: 1, max: 5, v: 3 })}${field('mitigation', t('mitigation'), { wide: 1 })}<div><button class="btn">${t('addRisk')}</button></div></form>` : ''}</section>`;
}

function comments(p, R) {
  const rows = S.state().comments.filter(c => c.pid === p.id), can = !R.every(r => r === 'quality');
  return `<section class="card"><h2>${t('comments')}</h2>${rows.length ? `<ul class="list">${rows.map(c => `<li><p class="small muted">${nm(c.by)} · ${fd(c.at)}</p><p>${esc(c.body)}</p></li>`).join('')}</ul>` : empty()}${can ? `<form class="stack" style="margin-top:10px" data-form="comment" data-pid="${p.id}">${field('body', t('addComment'), { area: 1, req: 1 })}<button class="btn primary">${t('send')}</button></form>` : ''}</section>`;
}

function defense(p, R, u) {
  const X = S.state(), c = X.committees[p.id], slot = X.slots[p.id], ss = S.scoreStatus(p.id), team = R.includes('leader') || R.includes('student'), g = X.grades[p.id], corr = X.corrections[p.id] || [];
  const assessor = R.includes('supervisor') || R.includes('committee') || R.includes('external'), mine = X.scores.find(s => s.pid === p.id && s.assessor === u.id);
  const pool = X.users.filter(x => x.roles.some(r => ['committee', 'external', 'supervisor'].includes(r.role)) && x.id !== p.supervisor).map(x => [x.id, `${nm(x)} · ${roleName(x.primary)}`]);
  let h = `<div class="grid"><section class="card"><h2>${t('committee')}</h2>${c ? `<ul class="list">${c.members.map(m => `<li>${nm(m.user)} ${badge('plain', t(m.kind))} ${m.conflict ? badge('red', t('conflict')) : ''}</li>`).join('')}</ul><p style="margin-top:8px">${c.approved ? badge('green', t('approvedBy')) : badge('amber', t('notApproved'))}</p>
      ${!c.approved && R.includes('hod') ? `<p style="margin-top:8px"><button class="btn primary" data-act="approveCommittee" data-pid="${p.id}">${t('approve')}</button></p>` : ''}
      ${c.members.some(m => m.user === u.id && !m.conflict) && p.stage <= 10 ? `<p style="margin-top:8px"><button class="btn sm danger" data-act="conflict" data-pid="${p.id}">${t('conflict')}</button></p>` : ''}` : empty()}
      ${R.includes('coordinator') && (!c || !c.approved) && p.stage >= 7 && p.stage <= 10 ? `<form class="box fields" style="margin-top:10px" data-form="committee" data-pid="${p.id}">${select('chair', t('chair'), pool, 'com1')}${select('examiner', t('examiner'), pool, 'com2')}${select('external', t('external'), pool, 'ext1')}<div><label>&nbsp;</label><button class="btn">${t('propose')}</button></div></form>` : ''}</section>
    <section class="card"><h2>${t('slot')}</h2>${slot ? `<p><b>${fd(slot.date)}</b> · <span class="ltr">${esc(slot.time)}</span> · ${esc(slot.room)}</p><p class="small muted">${t('released')} ${fd(slot.released_at)}</p>` : empty()}
      ${R.includes('coordinator') && p.stage === 10 && !g ? `<form class="box fields" style="margin-top:10px" data-form="slot" data-pid="${p.id}">${field('date', t('date'), { type: 'date', req: 1, v: slot ? slot.date : S.addDays(X.today, 10) })}${field('time', t('time'), { type: 'time', req: 1, v: slot ? slot.time : '10:00' })}${field('room', t('room'), { req: 1, v: slot ? slot.room : '' })}<div><label>&nbsp;</label><button class="btn">${t('scheduleBtn')}</button></div></form>` : ''}</section></div>`;
  if (p.stage === 10 || X.scores.some(s => s.pid === p.id)) {
    h += `<section class="card"><h2>${t('scoring')}</h2><p class="small">${t('submittedN')}: <b class="num">${ss.submitted} / ${ss.members.length}</b> · ${t('supScore')}: ${ss.supDone ? badge('green', t('signed')) : badge('amber', t('awaiting'))}</p>`;
    if (assessor && p.stage === 10) h += mine && mine.state === 'submitted' ? `<p class="note green" style="margin-top:8px">${t('scoreLocked')} ${t('total')}: <b class="num">${n1(S.weighted(mine.values))}</b></p>` :
      `<form class="box stack" style="margin-top:10px" data-form="score" data-pid="${p.id}"><div class="fields">${S.CRITERIA.map(k => field(k.id, `${t('c_' + k.id)} (${k.w}%)`, { type: 'number', min: 0, max: 100, v: mine ? mine.values[k.id] : '' })).join('')}</div><p class="small muted">${t('blind')}</p><div class="row"><button class="btn" name="go" value="draft">${t('saveDraft')}</button><button class="btn primary" name="go" value="submit">${t('submitScore')}</button></div></form>`;
    if (!team && ss.all && ss.supDone) { const vs = S.visibleScores(p.id);
      h += `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>${t('criterion')}</th><th class="n">${t('weight')}</th>${vs.map(s => `<th class="n">${nm(s.assessor)}</th>`).join('')}</tr></thead><tbody>${S.CRITERIA.map(k => `<tr><td>${t('c_' + k.id)}</td><td class="n">${k.w}%</td>${vs.map(s => `<td class="n">${esc(s.values[k.id])}</td>`).join('')}</tr>`).join('')}<tr><th>${t('total')}</th><td></td>${vs.map(s => `<td class="n"><b>${n1(S.weighted(s.values))}</b></td>`).join('')}</tr></tbody></table></div>
        <p class="small" style="margin-top:8px">${t('spread')}: <b class="num">${n1(ss.spread)}</b> (${t('set_moderation')}: ${X.settings.moderation})${c && c.moderated ? ` · ${t('moderation')}: ${esc(c.moderated)}` : ''}</p>
        <p class="note" style="margin-top:8px">${t('calc')}: <span class="ltr num">${n1(ss.comMean)} × ${X.settings.comShare}% + ${n1(ss.supTotal)} × ${X.settings.supShare}% = <b>${n1(ss.final)}</b></span></p>`;
      if (ss.needsModeration) h += `<p class="note amber" style="margin-top:8px">${t('moderationNeeded')}</p>${R.includes('chair') ? `<form class="box stack" style="margin-top:8px" data-form="moderate" data-pid="${p.id}">${field('note', t('moderation'), { area: 1, req: 1 })}<button class="btn">${t('save')}</button></form>` : ''}`;
      if (R.includes('chair') && p.stage === 10 && !ss.needsModeration) h += `<form class="box stack" style="margin-top:10px" data-form="decide" data-pid="${p.id}"><div class="fields">${select('decision', t('outcome'), ['pass', 'minor', 'major', 'redefense'].map(d => [d, t(d)]), 'minor')}${field('corrections', t('corrections'), { area: 1, wide: 1 })}</div><button class="btn primary">${t('record')}</button></form>`;
    } else if (!team) h += `<p class="small muted" style="margin-top:8px">${t('blind')}</p>`;
    h += `</section>`;
  }
  if (g) h += `<section class="card"><h2>${t('final')}</h2>${team && !g.released ? `<p class="note amber">${t('outcome')}: <b>${t(g.decision)}</b> · ${t('gradeHeld')}</p>` : `<div class="tiles"><div class="tile"><b>${n1(g.final)}</b><span>${t('final')}</span></div><div class="tile"><b>${n1(g.committee)}</b><span>${t('committeeMean')} (${X.settings.comShare}%)</span></div><div class="tile"><b>${n1(g.supervisor)}</b><span>${t('supScore')} (${X.settings.supShare}%)</span></div></div><p>${t('outcome')}: <b>${t(g.decision)}</b> · ${g.released ? badge('green', t('gradeReleased')) : badge('amber', t('gradeHeld'))}</p>`}
    ${corr.length ? `<h3 style="margin-top:12px">${t('corrections')}</h3><ul class="list">${corr.map(k => `<li class="row spread"><span>${esc(k.text)}</span>${k.verified ? badge('green', t('verified')) : (R.includes('chair') || (R.includes('supervisor') && k.severity !== 'major')) ? `<button class="btn sm" data-act="verifyCorr" data-pid="${p.id}" data-id="${k.id}">${t('verifyBtn')}</button>` : badge('amber', t('awaiting'))}</li>`).join('')}</ul>` : ''}</section>`;
  return h;
}

function paper(p, R, u) {
  const pa = S.state().papers[p.id]; if (!pa) return `<div class="card"><p class="muted">${t('lockedMsg')}</p></div>`;
  const rd = S.readiness(p.id), can = R.some(r => ['supervisor', 'leader', 'student'].includes(r)), sup = R.includes('supervisor'), lab = { depth: t('c_depth'), novelty: t('novelty'), data: t('test_data'), similarity: t('similarity'), literature: t('set_minSources') };
  return `<div class="grid"><section class="card"><h2>${t('readiness')}</h2><div class="tiles"><div class="tile ${rd.score >= 70 ? 'green' : rd.score >= 50 ? 'amber' : 'red'}"><b>${rd.score}</b><span>/ 100</span></div><div class="tile"><b style="font-size:1rem">${t('ps_' + pa.state)}</b><span>${t('status')}</span></div></div>${Object.entries(rd.parts).map(([k, v]) => hbar(lab[k], v, 100, Math.round(v))).join('')}</section>
  <section class="card"><h2>${t('venue')}</h2>${can ? `<form class="stack" data-form="paper" data-pid="${p.id}"><div class="fields">${field('venue', t('venue'), { wide: 1, v: pa.venue })}${field('indexing', t('indexing'), { v: pa.indexing })}${field('apc', t('apc'), { v: pa.apc })}${field('weeks', t('reviewWeeks'), { type: 'number', min: 0, v: pa.weeks })}${sup ? field('novelty', t('novelty'), { type: 'number', min: 0, max: 100, v: pa.novelty }) : ''}${field('doi', t('doi'), { dir: 'ltr', v: pa.doi })}</div><div class="row"><button class="btn">${t('save')}</button>${sup && !pa.verified ? `<button type="button" class="btn primary" data-act="verifyIdx" data-pid="${p.id}">${t('verifyIdx')}</button>` : ''}</div></form>` : `<p>${esc(pa.venue)} · ${esc(pa.indexing)}</p>`}<p style="margin-top:8px">${pa.verified ? badge('green', t('idxVerified')) : badge('amber', t('verifyIdx'))}</p></section></div>
  <section class="card"><h2>${t('authors')}</h2><ul class="list">${pa.authors.map(a => `<li><div class="row spread"><b>${a.order}. ${nm(a.user)}</b><span>${a.agreed ? badge('green', t('agreed')) : a.user === u.id ? `<button class="btn sm primary" data-act="agreeAuthor" data-pid="${p.id}">${t('agree')}</button>` : badge('amber', t('awaiting'))}</span></div><p class="small muted ltr">${esc(a.credit.join('; ')) || '–'}</p>${can ? `<details><summary class="small">CRediT</summary><form class="stack" data-form="credit" data-pid="${p.id}" data-user="${a.user}"><div class="fields">${S.CREDIT.map((r, i) => `<label class="check"><input type="checkbox" name="r${i}" ${a.credit.includes(r) ? 'checked' : ''}><span class="ltr">${esc(r)}</span></label>`).join('')}</div><button class="btn sm">${t('save')}</button></form></details>` : ''}</li>`).join('')}</ul></section>
  <section class="card"><h2>${t('status')}</h2><ul class="list small">${pa.events.map(e => `<li>${fd(e.at)} · ${t('ps_' + e.state)}</li>`).join('')}</ul>${sup ? `<form class="box fields" style="margin-top:10px" data-form="paperState" data-pid="${p.id}">${select('state', t('setState'), S.PAPER_STATES.map(s => [s, t('ps_' + s)]), pa.state)}<div><label>&nbsp;</label><button class="btn primary">${t('record')}</button></div></form>` : ''}</section>`;
}

// ---------- completion dashboard ----------
export const planned = p => p.stages.reduce((s, st, i) => s + (st.due && st.due <= S.state().today ? S.STAGES[i].w : 0), 0);
export const ring = (v, label = '', big = false) => { const r = 52, c = 2 * Math.PI * r, x = Math.max(0, Math.min(100, v || 0)); return `<div class="ring ${big ? 'big' : ''}" role="img" aria-label="${Math.round(x)}%"><svg viewBox="0 0 120 120"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--g1)"/><stop offset="1" stop-color="var(--g2)"/></linearGradient></defs><circle cx="60" cy="60" r="${r}" class="rt"/><circle cx="60" cy="60" r="${r}" class="rv" stroke="url(#rg)" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - x / 100)).toFixed(1)}" style="--c:${c.toFixed(1)}" transform="rotate(-90 60 60)"/></svg><div class="rc"><b><span data-count="${Math.round(x)}">${Math.round(x)}</span>%</b><span>${label}</span></div></div>`; };
export const gapText = (a, pl) => a >= pl ? `<span class="badge green">${t('ahead')}</span>` : `<span class="badge ${pl - a > 15 ? 'red' : 'amber'}">${pl - a} ${t('behind')}</span>`;
export function progressPanel(p) {
  const a = S.progress(p), pl = planned(p);
  return `<section class="card prog"><h2>${t('progDash')}</h2><div class="progtop">${ring(a, t('actual'))}<div class="progfacts"><div class="tiles">
    <div class="tile"><b>${a}%</b><span>${t('actual')}</span></div><div class="tile"><b>${pl}%</b><span>${t('planned')}</span></div><div class="tile ${p.status}"><b>${p.stages.filter((x, i) => S.STAGES[i].w && x.state === 'approved').length} / ${S.STAGES.filter(x => x.w).length}</b><span>${t('stagesDone')}</span></div></div>
    <p>${t('gapPlan')}: ${gapText(a, pl)}</p></div></div>
    <h3>${t('byStage')}</h3><div class="tl">${p.stages.map((st, i) => S.STAGES[i].w ? `<div class="${st.state}" title="${stName(i)}"><b>${i}</b>${S.STAGES[i].w}%</div>` : '').join('')}</div><div class="tablewrap"><table><thead><tr><th>${t('stage')}</th><th>${t('status')}</th><th>${t('due')}</th><th class="n">${t('weight')}</th><th class="n">${t('earned')}</th></tr></thead><tbody>${p.stages.map((st, i) => S.STAGES[i].w ? `<tr><td>${i}. ${stName(i)}</td><td>${stateBadge(st.state)}</td><td class="small nowrap">${fd(st.due)}</td><td class="n">${S.STAGES[i].w}%</td><td class="n"><b>${st.state === 'approved' ? S.STAGES[i].w : 0}%</b></td></tr>` : '').join('')}</tbody><tfoot><tr><td colspan="3"><b>${t('progress')}</b></td><td class="n">100%</td><td class="n"><b>${a}%</b></td></tr></tfoot></table></div></section>`;
}
export function progressBoard(ps, o = {}) {
  if (!ps.length) return '';
  const rows = ps.map(p => ({ p, a: S.progress(p), pl: planned(p) })).sort((x, y) => y.a - x.a), avg = rows.reduce((s, x) => s + x.a, 0) / rows.length, avgPl = rows.reduce((s, x) => s + x.pl, 0) / rows.length;
  const bands = [[0, 25], [26, 50], [51, 75], [76, 100]].map(([lo, hi]) => [`${lo}–${hi}%`, rows.filter(x => x.a >= lo && x.a <= hi).length]);
  const depts = o.dept ? [...new Set(ps.map(p => p.dept))].map(d => { const r = rows.filter(x => x.p.dept === d); return [d, r.reduce((s, x) => s + x.a, 0) / r.length, r.length]; }) : [];
  return `<section class="card prog"><h2>${t('progDash')} <small>${rows.length} · ${t('projects')}</small></h2><div class="progtop">${ring(avg, t('avgProgress'))}<div class="progfacts">
    <div class="tiles"><div class="tile"><b>${Math.round(avg)}%</b><span>${t('avgProgress')}</span></div><div class="tile"><b>${Math.round(avgPl)}%</b><span>${t('planned')}</span></div><div class="tile ${rows.some(x => x.a < x.pl) ? 'amber' : 'green'}"><b>${rows.filter(x => x.a < x.pl).length}</b><span>${t('behindCount')}</span></div></div>
    <h3>${t('distProg')}</h3>${bands.map(([l, n]) => hbar(`<span class="ltr">${l}</span>`, n, rows.length, n)).join('')}
    ${depts.length > 1 ? `<h3>${t('byDept')}</h3>${depts.map(([d, v, n]) => hbar(`${deptName(d)} (${n})`, v, 100, Math.round(v) + '%')).join('')}` : ''}</div></div>
    <h3>${t('byProject')}</h3><div class="prows">${rows.map(({ p, a, pl }) => `<div class="prow"><div class="pt">${S.canSee(S.me(), p) ? `<a href="#project-${p.id}">${title(p)}</a>` : `<span>${title(p)}</span>`}<span class="small muted"><span class="ltr">${p.id}</span> · ${p.stage}. ${stName(p.stage)}</span></div><div class="hmap" role="img" aria-label="${t('stage')} ${p.stage}">${p.stages.map((st, i) => S.STAGES[i].w ? `<i class="${st.state}" title="${i}. ${stName(i)}"></i>` : '').join('')}</div><div class="pbar" role="img" aria-label="${a}%"><i class="${p.status}" style="width:${a}%"></i><u style="inset-inline-start:${pl}%" title="${t('planned')} ${pl}%"></u></div><b class="num">${a}%</b><span class="gap ${a < pl ? 'neg' : ''}" title="${t('gapPlan')}">${a - pl > 0 ? '+' : ''}${a - pl}</span>${rag(p)}</div>`).join('')}</div>
    <p class="small muted legend"><i class="lg-bar"></i>${t('actual')} <i class="lg-tick"></i>${t('planned')}</p><div class="lgd"><span><i class="approved"></i>${t('s_approved')}</span><span><i class="open"></i>${t('s_open')}</span><span><i class="submitted"></i>${t('s_submitted')}</span><span><i></i>${t('s_locked')}</span></div></section>`;
}
