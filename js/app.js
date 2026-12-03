// GPMS application shell: routing, role dashboards, lists and actions.
import * as S from './store.js';
import { buildSeed } from './seed.js';
import { REGISTER, NOTE } from './i18n.js';
import { L, t, esc, nm, title, stName, fd, n1, pc, badge, rag, stateBadge, roleName, deptName, errText, noteText, bar, hbar, opt, field, select, empty, plink } from './ui.js';
import { projectView, tasksFor, deadlineText, steps, TABS, progressPanel, progressBoard, ring, planned } from './project.js';

const KEY = 'gpms_demo_v1', OUT = 'gpms_outbox_v1', DRAFT = 'gpms_draft_';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable: keep working in memory */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } } };
const mem = {};
const ctx = { outbox: store.get(OUT) || [], simOffline: false, filter: { dept: '', status: '', q: '' }, draft: k => store.get(DRAFT + k) || mem[k] || {} };
const offline = () => ctx.simOffline || navigator.onLine === false;
const saved = store.get(KEY);
if (saved && saved.v === 1) S.init(saved, s => store.set(KEY, s)); else { S.init(buildSeed(), s => store.set(KEY, s)); S.runDailyJob(); }
const X = () => S.state(), me = () => S.me();
const is = (role, dept) => S.hasRole(me(), role, dept);
const myDept = () => (me().roles.find(r => r.dept) || {}).dept || '';
const staffRole = () => me().primary;

// ---------- toast ----------
let toastTimer;
function toast(msg, err) { let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); document.body.appendChild(el); } el.className = 'toast' + (err ? ' err' : ''); el.setAttribute('role', err ? 'alert' : 'status'); el.textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), err ? 6000 : 3200); }

// ---------- navigation ----------
function navItems() {
  const r = staffRole(), items = [['home', t('home')]];
  if (r !== 'admin' && r !== 'dean') items.push(['projects', t('projects')]);
  if (['student', 'supervisor', 'coordinator', 'hod'].includes(r)) items.push(['titles', t('titles')]);
  if (!['admin', 'dean', 'quality'].includes(r)) items.push(['schedule', t('schedule')]);
  if (['coordinator', 'hod', 'quality', 'dean'].includes(r)) items.push(['reports', t('reports')]);
  items.push(['templates', t('templates')], ['inbox', t('inbox')]);
  if (['admin', 'quality'].includes(r)) items.push(['admin', t('admin')]);
  return items;
}
const unread = () => X().notifications.filter(n => n.to === me().id && !n.read).length + X().escalations.filter(e => e.to === me().id && !e.ack).length;
function route() { const h = (location.hash || '#home').slice(1); if (h.startsWith('project-')) { const parts = h.slice(8).split('-'); const tab = TABS.includes(parts[parts.length - 1]) ? parts.pop() : 'overview'; return { page: 'project', pid: parts.join('-'), tab }; } return { page: h || 'home' }; }

// ---------- shell: command centre, one top bar with the navigation ----------
const svg = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const F = 'fill="color-mix(in srgb,currentColor 28%,transparent)"';
const APPS = [
  { k: 'dashboard', a: '#2563eb', ic: `<rect x="3" y="3" width="8" height="10" rx="2" ${F}/><rect x="13" y="3" width="8" height="6" rx="2" ${F}/><rect x="13" y="11" width="8" height="10" rx="2" ${F}/><rect x="3" y="15" width="8" height="6" rx="2" ${F}/>`, ar: ['لوحة المؤشرات', 'مؤشرات الأداء والمهام'], en: ['Dashboard', 'KPIs and tasks'] },
  { k: 'progress', a: '#7c3aed', ic: `<circle cx="12" cy="12" r="9" ${F}/><path d="M12 3a9 9 0 0 1 9 9"/><path d="M8.5 12.500l2.5 2.5 4.5-5"/>`, ar: ['نسبة الإنجاز', 'الفعلي مقابل المخطط'], en: ['Completion', 'Actual against plan'] },
  { k: 'projects', a: '#0891b2', ic: `<path d="M3 7h6l2 2h10v10H3z" ${F}/>`, ar: ['المشاريع', 'سجل مشاريع التخرج'], en: ['Projects', 'Graduation project register'] },
  { k: 'myproject', a: '#0891b2', ic: `<path d="M3 7h6l2 2h10v10H3z" ${F}/><path d="M9 14l2 2 4-4"/>`, ar: ['مشروعي', 'نظرة عامة على المشروع'], en: ['My project', 'Project overview'], tab: 'overview' },
  { k: 'stages', a: '#16a34a', ic: `<path d="M4 20V6l8-3 8 3v14" ${F}/><path d="M4 12h16M12 3v17"/>`, ar: ['المراحل والبوابات', 'التسليم والاعتماد'], en: ['Stages and gates', 'Submit and approve'], tab: 'stages' },
  { k: 'documents', a: '#0d9488', ic: `<path d="M6 3h9l4 4v14H6z" ${F}/><path d="M14 3v5h5M9 13h7M9 17h7"/>`, ar: ['الوثائق', 'رفع الملفات والإصدارات'], en: ['Documents', 'Uploads and versions'], tab: 'documents' },
  { k: 'logbook', a: '#d97706', ic: `<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" ${F}/><path d="M9 8h6M9 12h6M9 16h3"/>`, ar: ['السجل الأسبوعي', 'إدخالات وتوقيع المشرف'], en: ['Weekly logbook', 'Entries and sign-off'], tab: 'logbook' },
  { k: 'meetings', a: '#e11d48', ic: `<circle cx="9" cy="9" r="3" ${F}/><circle cx="17" cy="10" r="2.5" ${F}/><path d="M3 20c0-3 2.5-5 6-5s6 2 6 5M15 15.500c3 0 6 1.5 6 4.5"/>`, ar: ['الاجتماعات', 'محاضر وقرارات'], en: ['Meetings', 'Minutes and actions'], tab: 'meetings' },
  { k: 'plan', a: '#4f46e5', ic: `<path d="M4 6h10M4 12h14M4 18h8" stroke-width="4" opacity=".35"/><path d="M4 6h6M4 12h10M4 18h5" stroke-width="4"/>`, ar: ['الجدول الزمني والمخاطر', 'الخطة وسجل المخاطر'], en: ['Plan and risks', 'Timeline and risk register'], tab: 'plan' },
  { k: 'comments', a: '#0284c7', ic: `<path d="M4 5h16v11H9l-5 4z" ${F}/><path d="M8 9h8M8 12h5"/>`, ar: ['التعليقات', 'ملاحظات المشرف'], en: ['Comments', 'Supervisor feedback'], tab: 'comments' },
  { k: 'defense', a: '#b45309', ic: `<path d="M2 9l10-5 10 5-10 5z" ${F}/><path d="M6 11.500V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.500M22 9v6"/>`, ar: ['المناقشة والدرجات', 'اللجنة والتقييم'], en: ['Defense and grades', 'Committee and scoring'], tab: 'defense' },
  { k: 'paper', a: '#be185d', ic: `<path d="M5 3h14v18H5z" ${F}/><path d="M8 7h8M8 11h8M8 15h5"/><circle cx="17" cy="17" r="3" fill="currentColor" stroke="none"/>`, ar: ['الورقة البحثية', 'من الرسالة إلى النشر'], en: ['Research paper', 'From thesis to publication'], tab: 'paper' },
  { k: 'titles', a: '#ca8a04', ic: `<path d="M12 3a6 6 0 0 0-4 10.500c.7.7 1 1.5 1 2.500h6c0-1 .3-1.8 1-2.500A6 6 0 0 0 12 3z" ${F}/><path d="M9 19h6M10 22h4"/>`, ar: ['بنك العناوين', 'اقتراح العناوين واعتمادها'], en: ['Title bank', 'Propose and approve titles'] },
  { k: 'schedule', a: '#dc2626', ic: `<rect x="3" y="5" width="18" height="16" rx="2" ${F}/><path d="M3 10h18M8 3v4M16 3v4"/>`, ar: ['جدول المناقشات', 'المواعيد والقاعات'], en: ['Defense schedule', 'Dates and rooms'] },
  { k: 'reports', a: '#9333ea', ic: `<path d="M4 20V10M10 20V4M16 20v-7" stroke-width="3"/><path d="M21 20H3"/>`, ar: ['المؤشرات والتقارير', 'تقارير الأقسام والتصدير'], en: ['KPIs and reports', 'Department reports, export'] },
  { k: 'templates', a: '#059669', ic: `<path d="M4 4h7v7H4z" ${F}/><path d="M13 4h7v7h-7z" ${F}/><path d="M4 13h7v7H4z" ${F}/><path d="M13 13h7v7h-7z"/>`, ar: ['النماذج والقوالب', 'نماذج وقوائم وأدلة'], en: ['Forms and templates', 'Forms, checklists, guides'] },
  { k: 'inbox', a: '#ea580c', ic: `<path d="M3 13l3-8h12l3 8v6H3z" ${F}/><path d="M3 13h5l1 3h6l1-3h5"/>`, ar: ['الوارد', 'التنبيهات والتصعيدات'], en: ['Inbox', 'Notices and escalations'] },
  { k: 'admin', a: '#475569', ic: `<circle cx="12" cy="12" r="7" ${F}/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>`, ar: ['الإعدادات', 'المستخدمون والقواعد'], en: ['Settings', 'Users and rules'] },
].map(x => ({ ...x, ic: x.ic.replace(/(\d)\.(\d)00\b/g, '$1.$2') }));
const myProject = () => me().primary === 'student' || me().primary === 'leader' ? S.visibleProjects().find(p => p.members.includes(me().id)) : null;
function appsFor() {
  const nav = navItems().map(x => x[0]), mine = myProject();
  return APPS.filter(x => x.tab ? !!mine : x.k === 'dashboard' ? true : x.k === 'progress' ? nav.includes('projects') || nav.includes('reports') : x.k === 'projects' ? nav.includes('projects') && !mine : nav.includes(x.k))
    .map(x => ({ ...x, href: x.tab ? `#project-${mine.id}${x.tab === 'overview' ? '' : '-' + x.tab}` : '#' + x.k }));
}
function progressPage() {
  const mine = myProject(), ps = ['dean', 'quality'].includes(me().primary) ? X().projects : S.visibleProjects(), head = `<div class="head"><h1>${t('progDash')}</h1><p>${mine ? title(mine) : ps.length + ' · ' + t('projects')}</p></div>`;
  return head + (mine ? progressPanel(mine) : ps.length ? progressBoard(ps, { dept: 1 }) : `<section class="card">${empty()}</section>`);
}
function render() {
  const lang = L(), r = route(), u = me(); document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = `${t('app')} · ${t('appLong')}`;
  const nav = navItems().map(x => x[0]), apps = appsFor(), allowed = [...nav, 'dashboard', ...(apps.some(x => x.k === 'progress') ? ['progress'] : [])]; let view;
  if (r.page === 'project') view = projectView(r.pid, r.tab, ctx);
  else if (!allowed.includes(r.page) || r.page === 'home') view = dash();
  else view = { dashboard: dash, progress: progressPage, projects, titles, schedule, reports, templates, inbox, admin }[r.page]();
  const un = unread(), mine = myProject();
  const cur = r.page === 'project' ? (mine && mine.id === r.pid ? (apps.find(x => x.tab === r.tab) || {}).k : 'projects') : allowed.includes(r.page) && r.page !== 'home' ? r.page : 'dashboard';
  const tabs = apps.map(x => `<a href="${x.k === 'dashboard' ? '#home' : x.href}" ${x.k === cur ? 'aria-current="page"' : ''}>${x.k === 'dashboard' ? (lang === 'ar' ? 'نظرة عامة' : 'Overview') : x[lang][0]}${x.k === 'inbox' && un ? `<span class="count">${un}</span>` : ''}</a>`).join('');
  document.getElementById('app').innerHTML = `<div class="app"><div class="main"><header class="top">
    <a class="logo" href="#home" title="${t('faculty')}"><b>${t('app')}</b></a><span class="live ${offline() ? 'off' : ''}">● ${t('demo')} · ${fd(X().today)}</span>
    <nav class="nav" aria-label="${t('home')}">${tabs}</nav>
    <div class="top-actions"><button class="lang-btn" data-act="lang" lang="${lang === 'ar' ? 'en' : 'ar'}">${t('lang')}</button>
    <a class="iconbtn bell" href="#inbox" title="${t('inbox')}" aria-label="${t('inbox')}">${svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>')}${un ? `<span class="count">${un}</span>` : ''}</a>
    <button class="iconbtn" data-act="theme" title="${t('theme')}" aria-label="${t('theme')}">${svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/>')}</button>
    <button class="who" data-act="demo" aria-haspopup="dialog"><b>${nm(u)}</b> <small>${roleName(u.primary)}</small></button></div></header>
    ${offline() ? `<div class="banner" role="status">${t('offline')}${ctx.outbox.length ? ` (${ctx.outbox.length})` : ''}</div>` : ''}
    <main id="main" tabindex="-1" class="${location.hash !== lastHash ? 'anim' : ''}">${view}</main></div></div>`;
  if (location.hash !== lastHash) { lastHash = location.hash; countUp(); }
}
let lastHash = null;
function countUp() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.anim [data-count]').forEach(el => { const to = +el.dataset.count, t0 = performance.now(), dur = 900; if (!to) return; const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e); if (k < 1 && el.isConnected) requestAnimationFrame(step); else if (el.isConnected) el.textContent = to; }; el.textContent = '0'; requestAnimationFrame(step); });
}

// ---------- dashboards ----------
const tile = (v, label, cls = '') => `<div class="tile ${cls}"><b>${v}</b><span>${label}</span></div>`;
const projTable = (ps, o = {}) => ps.length ? `<div class="tablewrap"><table><thead><tr><th>${t('title')}</th><th>${t('stage')}</th><th>${t('status')}</th><th>${t('due')}</th>${o.sup ? `<th>${t('supervisor')}</th>` : ''}<th class="n">${t('progress')}</th></tr></thead><tbody>${ps.map(p => `<tr><td>${plink(p)}<br><span class="small muted ltr">${p.id}</span> ${p.confidential ? badge('red plain', t('confidential')) : ''}</td><td>${p.stage}. ${stName(p.stage)}<br>${stateBadge(S.stageOf(p).state)}</td><td>${rag(p)}</td><td class="small">${deadlineText(p)}</td>${o.sup ? `<td>${nm(p.supervisor)}</td>` : ''}<td class="n">${S.progress(p)}%</td></tr>`).join('')}</tbody></table></div>` : empty();
const waitingDays = p => S.diffDays(X().today, S.stageOf(p).submitted_at || X().today);
const reviewList = ps => ps.length ? `<ul class="list">${ps.map(p => `<li><a href="#project-${p.id}-stages">${title(p)}</a><br><span class="small muted">${p.stage}. ${stName(p.stage)} · ${waitingDays(p)} ${t('days')} ${S.reviewOverdue(p) ? badge('red plain', t('late')) : ''}</span></li>`).join('')}</ul>` : empty();
const escList = (list, canAck) => list.length ? `<ul class="list">${list.map(e => { const p = X().projects.find(x => x.id === e.pid); return `<li class="row spread"><span>${badge(e.level === 'amber' ? 'amber' : 'red', e.level === 'council' ? t('lvl_council') : t(e.level))} ${p && S.canSee(me(), p) ? plink(p) : `<span class="ltr">${e.pid}</span>`}<br><span class="small muted">${fd(e.at)} · ${e.reason.split('+').filter(Boolean).map(r => t('why_' + r)).join(' · ')}</span></span>${e.ack ? badge('green', t('acked')) : canAck && e.to === me().id ? `<button class="btn sm" data-act="ack" data-id="${e.id}">${t('ack')}</button>` : badge('amber', t('awaiting'))}</li>`; }).join('')}</ul>` : empty();
const loadCard = dept => { const sups = X().users.filter(u => u.primary === 'supervisor' && (!dept || u.dept === dept)); return `<section class="card"><h2>${t('supLoad')} <small>${t('set_loadLimit')}: ${X().settings.loadLimit}</small></h2>${sups.map(u => hbar(nm(u), S.loadOf(u.id), X().settings.loadLimit, S.loadOf(u.id))).join('')}</section>`; };
const stageChart = ps => `<section class="card"><h2>${t('projectsByStage')}</h2>${S.STAGES.map(s => { const n = ps.filter(p => p.stage === s.no).length; return n ? hbar(`${s.no}. ${stName(s.no)}`, n, Math.max(1, ps.length), n) : ''; }).join('')}</section>`;
const kpiTiles = k => `<div class="tiles">${tile(k.projects, t('projects'))}${tile(k.green, t('green'), 'green')}${tile(k.amber, t('amber'), 'amber')}${tile(k.red, t('red'), 'red')}${tile(pc(k.onTime), t('onTime'))}${tile(pc(k.logbook), t('logComp'))}${tile(n1(k.revisionCycles), t('revCycles'))}${tile(pc(k.simMean), t('simMean'))}${tile(pc(k.simMax), t('simMax'))}${tile(k.papersSubmitted, t('papersSub'))}${tile(k.papersAccepted, t('papersAcc'))}${tile(pc(k.industry), t('industryPct'))}</div>`;
const defenses = ps => { const rows = ps.filter(p => X().slots[p.id] && p.stage <= 10).sort((a, b) => X().slots[a.id].date.localeCompare(X().slots[b.id].date)); return rows.length ? `<ul class="list">${rows.map(p => { const s = X().slots[p.id]; return `<li><b>${fd(s.date)}</b> · <span class="ltr">${esc(s.time)}</span> · ${esc(s.room)}<br><a href="#project-${p.id}-defense">${title(p)}</a></li>`; }).join('')}</ul>` : empty(); };

function dash() {
  const u = me(), r = u.primary, ps = S.visibleProjects(u), head = `<div class="head hero"><h1>${L() === 'ar' ? 'نظرة عامة' : 'Overview'} · ${roleName(r)}</h1><p>${nm(u)}${u.dept ? ' · ' + deptName(u.dept) : ''}</p></div>`;
  if (r === 'student') {
    const p = ps.find(x => x.stage < 12) || ps[0]; if (!p) return head + `<div class="card"><p>${t('noProject')}</p><p style="margin-top:8px"><a class="btn primary" href="#titles">${t('titles')}</a></p></div>`;
    const st = S.stageOf(p), tasks = tasksFor(p, u), notes = X().notifications.filter(n => n.to === u.id).slice(-5).reverse(), last = X().gates.filter(g => g.pid === p.id && g.comments).slice(-1)[0];
    const ar = L() === 'ar', a = S.progress(p), pl = planned(p), left = st.due ? S.diffDays(st.due, X().today) : null, won = X().gates.filter(g => g.pid === p.id && g.decision === 'approved').slice(-1)[0], fresh = won && S.diffDays(X().today, won.at) <= 14;
    const first = esc((ar ? u.name_ar : u.name_en).split(' ')[0]);
    return `<section class="shero"><div class="aurora" aria-hidden="true"></div>
      ${fresh ? `<p class="won"><span class="spark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span><b>${ar ? 'أحسنت!' : 'Well done!'}</b> ${ar ? 'اعتُمدت المرحلة' : 'Stage approved:'} ${won.stage}. ${stName(won.stage)} <span class="plus">+${S.STAGES[won.stage].w}%</span></p>` : ''}
      <div class="sh-main">${ring(a, t('progress'), true)}<div class="sh-txt"><p class="hello">${ar ? 'مرحباً' : 'Hello'} ${first} 👋</p><h1><a href="#project-${p.id}">${title(p)}</a></h1>
        <p class="chips"><span class="chip ltr">${p.id}</span><span class="chip">${t('supervisor')}: ${nm(p.supervisor)}</span>${rag(p)}<span class="chip">${t('planned')}: <b class="num">${pl}%</b></span></p>
        <div class="sh-cta">${tasks[0] ? `<a class="btn primary glow" href="#project-${p.id}-${tasks[0].tab}">${tasks[0].text}</a>` : ''}${left !== null && p.stage < 12 ? `<span class="count-down ${left < 0 ? 'late' : ''}"><b class="num" data-count="${Math.abs(left)}">${Math.abs(left)}</b><small>${left < 0 ? t('late') : t('dueIn')} · ${fd(st.due)}</small></span>` : ''}</div></div></div>
      <ol class="journey" aria-label="${t('stage')} ${p.stage}">${p.stages.map((x, i) => S.STAGES[i].w ? `<li class="${x.state} ${i === p.stage ? 'cur' : ''}" style="--i:${i}"><a href="#project-${p.id}-stages" title="${i}. ${stName(i)}"><i>${x.state === 'approved' ? '✓' : i}</i><span>${stName(i)}</span></a></li>` : '').join('')}</ol></section>${progressPanel(p)}
      <div class="grid"><section class="card"><h2>${t('tasks')}</h2>${tasks.length ? `<ul class="list">${tasks.map(x => `<li><a href="#project-${p.id}-${x.tab}">${x.text}</a></li>`).join('')}</ul>` : empty()}</section>
      <section class="card"><h2>${t('feedback')}</h2>${last ? `<div class="note" style="margin-bottom:8px"><span class="small muted">${nm(last.by)} · ${fd(last.at)}</span><br>${esc(last.comments)}</div>` : ''}${notes.length ? `<ul class="list small">${notes.map(n => `<li>${esc(noteText(n))} <span class="muted">· ${fd(n.at)}</span></li>`).join('')}</ul>` : empty()}<p style="margin-top:8px"><a class="btn sm" href="#project-${p.id}-comments">${t('comments')}</a> <a class="btn sm" href="#templates">${t('templates')}</a></p></section></div>`;
  }
  if (r === 'supervisor' || r === 'cosupervisor') {
    const mine = ps.filter(p => p.supervisor === u.id || p.cosup === u.id), rev = mine.filter(p => S.rolesOn(u, p).includes(S.requiredReviewer(p))), logs = X().logbook.filter(l => l.state === 'submitted' && mine.some(p => p.id === l.pid && p.supervisor === u.id));
    return head + `<div class="tiles">${tile(mine.filter(p => p.stage < 12).length + ' / ' + X().settings.loadLimit, t('supLoad'))}${tile(rev.length, t('pendingReviews'), rev.length ? 'amber' : '')}${tile(logs.length, t('unsigned'), logs.length ? 'amber' : '')}${tile(mine.filter(p => p.status !== 'green').length, t('delayed'), 'red')}</div>${progressBoard(mine)}
      <div class="grid"><section class="card"><h2>${t('pendingReviews')}</h2>${reviewList(rev)}</section><section class="card"><h2>${t('unsigned')}</h2>${logs.length ? `<ul class="list">${logs.map(l => { const p = S.proj(l.pid); return `<li><a href="#project-${p.id}-logbook">${title(p)}</a><br><span class="small muted">${t('week')} ${l.week} · ${S.diffDays(X().today, l.at)} ${t('days')}</span></li>`; }).join('')}</ul>` : empty()}</section></div>
      <section class="card"><h2>${t('projects')}</h2>${projTable(mine)}</section>`;
  }
  if (r === 'committee' || r === 'external') {
    const mine = ps.filter(p => X().committees[p.id]);
    return head + `<section class="card"><h2>${t('assigned')}</h2>${mine.length ? `<ul class="list">${mine.map(p => { const s = X().slots[p.id], sc = X().scores.find(z => z.pid === p.id && z.assessor === u.id), ss = S.scoreStatus(p.id); return `<li><a href="#project-${p.id}-defense"><b>${title(p)}</b></a><br><span class="small muted">${s ? `${fd(s.date)} · <span class="ltr">${esc(s.time)}</span> · ${esc(s.room)} · ` : ''}${t('submittedN')}: ${ss.submitted}/${ss.members.length}</span><br>${p.stage === 10 ? (sc && sc.state === 'submitted' ? badge('green', t('scoreLocked')) : `<a class="btn sm primary" href="#project-${p.id}-defense">${t('toScore')}</a>`) : stateBadge(S.stageOf(p).state)} <a class="btn sm" href="#project-${p.id}-documents">${t('documents')}</a></li>`; }).join('')}</ul>` : empty()}</section>`;
  }
  if (r === 'coordinator' || r === 'hod') {
    const d = u.dept, k = S.kpis(d), dec = ps.filter(p => S.rolesOn(u, p).includes(S.requiredReviewer(p))), tl = X().titles.filter(x => x.dept === d && (r === 'hod' ? x.state === 'screened' : x.state === 'submitted'));
    const com = ps.filter(p => X().committees[p.id] && !X().committees[p.id].approved), eth = ps.filter(p => p.ethics && X().ethics[p.id] && !X().ethics[p.id].verified), esc_ = X().escalations.filter(e => ps.some(p => p.id === e.pid)).slice(-8).reverse();
    return head + kpiTiles(k) + progressBoard(ps) + `<div class="grid"><section class="card"><h2>${t('toDecide')}</h2>${reviewList(dec)}${tl.length ? `<p style="margin-top:8px"><a href="#titles">${t('titles')}: ${tl.length}</a></p>` : ''}${r === 'hod' && com.length ? `<ul class="list">${com.map(p => `<li><a href="#project-${p.id}-defense">${t('approve')}: ${t('committee')} · ${title(p)}</a></li>`).join('')}</ul>` : ''}${r === 'coordinator' && eth.length ? `<ul class="list">${eth.map(p => `<li><a href="#project-${p.id}-documents">${t('verify')}: ${t('ethics')} · ${title(p)}</a></li>`).join('')}</ul>` : ''}</section>
      <section class="card"><h2>${t('escalations')}</h2>${escList(esc_, true)}</section></div>
      <section class="card"><h2>${t('delayed')}</h2>${projTable(ps.filter(p => p.status !== 'green'), { sup: 1 })}</section>
      <div class="grid">${stageChart(ps)}${loadCard(d)}<section class="card"><h2>${t('defenseSoon')}</h2>${defenses(ps)}<p class="small muted" style="margin-top:8px">${t('bankCount')}: ${X().titles.filter(x => x.dept === d && x.state === 'bank').length}</p></section></div>`;
  }
  if (r === 'quality' || r === 'dean') {
    const rows = ['ME', 'PE', 'BME'].map(d => [d, S.kpis(d)]);
    return head + kpiTiles(S.kpis()) + progressBoard(X().projects, { dept: 1 }) + `<section class="card"><h2>${t('dept')}</h2><div class="tablewrap"><table><thead><tr><th>${t('dept')}</th><th class="n">${t('projects')}</th><th class="n">${t('green')}</th><th class="n">${t('amber')}</th><th class="n">${t('red')}</th><th class="n">${t('onTime')}</th><th class="n">${t('logComp')}</th><th class="n">${t('simMean')}</th><th class="n">${t('industryPct')}</th></tr></thead><tbody>${rows.map(([d, k]) => `<tr><td>${deptName(d)}</td><td class="n">${k.projects}</td><td class="n">${k.green}</td><td class="n">${k.amber}</td><td class="n">${k.red}</td><td class="n">${pc(k.onTime)}</td><td class="n">${pc(k.logbook)}</td><td class="n">${pc(k.simMean)}</td><td class="n">${pc(k.industry)}</td></tr>`).join('')}</tbody></table></div><p style="margin-top:10px"><a class="btn primary" href="#reports">${t('reports')}</a></p></section>
      ${r === 'quality' ? `<section class="card"><h2>${t('delayed')}</h2>${projTable(ps.filter(p => p.status !== 'green'), { sup: 1 })}</section>` : `<p class="note">${t('deanNote')}</p>`}`;
  }
  return head + `<p class="note">${t('adminNote')}</p><p style="margin-top:10px"><a class="btn primary" href="#admin">${t('admin')}</a></p>`;
}

function projects() {
  const f = ctx.filter, all = S.visibleProjects(), depts = [...new Set(all.map(p => p.dept))];
  const ps = all.filter(p => (!f.dept || p.dept === f.dept) && (!f.status || p.status === f.status) && (!f.q || (p.title_en + p.title_ar + p.id).toLowerCase().includes(f.q.toLowerCase())));
  return `<div class="head"><h1>${t('projects')}</h1><p>${ps.length} / ${all.length}</p></div><form class="card fields" data-form="filter">${field('q', t('search'), { v: f.q })}${depts.length > 1 ? select('dept', t('dept'), [['', t('all')], ...depts.map(d => [d, deptName(d)])], f.dept) : ''}${select('status', t('status'), [['', t('all')], ['green', t('green')], ['amber', t('amber')], ['red', t('red')]], f.status)}<div><label>&nbsp;</label><button class="btn">${t('search')}</button></div></form><section class="card">${projTable(ps, { sup: 1 })}</section>`;
}

function titles() {
  const u = me(), r = u.primary, d = u.dept, rows = X().titles.filter(x => !d || x.dept === d || r === 'student'), col = { submitted: 'amber', screened: 'info', bank: 'green', assigned: '', rejected: 'red' };
  const free = X().users.filter(s => s.primary === 'student' && !X().projects.some(p => p.members.includes(s.id) && p.stage < 12)).map(s => [s.id, nm(s)]);
  const sups = X().users.filter(s => s.primary === 'supervisor' && s.dept === d).map(s => [s.id, `${nm(s)} (${S.loadOf(s.id)}/${X().settings.loadLimit})`]);
  return `<div class="head"><h1>${t('titles')}</h1><p>${t('bankCount')}: ${rows.filter(x => x.state === 'bank').length}</p></div>
  <section class="card"><div class="tablewrap"><table><thead><tr><th>${t('title')}</th><th>${t('dept')}</th><th>${t('source')}</th><th>${t('state')}</th><th></th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(L() === 'ar' ? x.title_ar : x.title_en)}<br><span class="small muted">${nm(x.by)} · ${fd(x.at)}</span></td><td>${x.dept}</td><td>${t(x.source)}${x.partner ? `<br><span class="small muted">${esc(x.partner)}</span>` : ''}</td><td>${badge(col[x.state], t('t_' + x.state))}</td><td class="nowrap">${r === 'coordinator' && x.state === 'submitted' ? `<button class="btn sm" data-act="title" data-id="${x.id}" data-to="screened">${t('screen')}</button> <button class="btn sm danger" data-act="title" data-id="${x.id}" data-to="rejected">${t('reject')}</button>` : ''}${r === 'hod' && x.state === 'screened' ? `<button class="btn sm primary" data-act="title" data-id="${x.id}" data-to="bank">${t('toBank')}</button> <button class="btn sm danger" data-act="title" data-id="${x.id}" data-to="rejected">${t('reject')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section>
  ${r === 'coordinator' ? `<form class="card stack" data-form="assign"><h2>${t('assign')}</h2><div class="fields">${select('titleId', t('title'), rows.filter(x => x.state === 'bank').map(x => [x.id, esc(L() === 'ar' ? x.title_ar : x.title_en)]), '', { wide: 1 })}${select('leader', t('r_leader'), free)}${select('m2', t('member') + ' 2', [['', '–'], ...free])}${select('m3', t('member') + ' 3', [['', '–'], ...free])}${select('supervisor', t('supervisor'), sups)}${field('override', t('overrideReason'))}</div><button class="btn primary">${t('assign')}</button></form>` : ''}
  ${r !== 'hod' ? `<form class="card stack" data-form="propose"><h2>${t('proposeTitle')} <small><kbd>UOT-ENG-GP-F01</kbd></small></h2><div class="fields">${field('title_en', t('titleEn'), { req: 1, dir: 'ltr', wide: 1 })}${field('title_ar', t('titleAr'), { req: 1, dir: 'rtl', wide: 1 })}${field('summary', t('summary'), { area: 1, req: 1, wide: 1 })}${d ? '' : select('dept', t('dept'), ['ME', 'PE', 'BME'].map(x => [x, deptName(x)]))}${select('source', t('source'), ['academic', 'industry', 'student'].map(x => [x, t(x)]), r === 'student' ? 'student' : 'academic')}${field('partner', t('partner'))}</div><label class="check"><input type="checkbox" name="ethics"><span>${t('ethicsControlled')}</span></label><button class="btn primary">${t('send')}</button></form>` : ''}`;
}

function schedule() {
  const ps = S.visibleProjects().filter(p => X().slots[p.id]).sort((a, b) => X().slots[a.id].date.localeCompare(X().slots[b.id].date));
  return `<div class="head"><h1>${t('schedule')}</h1></div><section class="card">${ps.length ? `<div class="tablewrap"><table><thead><tr><th>${t('date')}</th><th>${t('time')}</th><th>${t('room')}</th><th>${t('title')}</th><th>${t('committee')}</th></tr></thead><tbody>${ps.map(p => { const s = X().slots[p.id], c = X().committees[p.id]; return `<tr><td class="nowrap">${fd(s.date)}</td><td><span class="ltr">${esc(s.time)}</span></td><td>${esc(s.room)}</td><td><a href="#project-${p.id}-defense">${title(p)}</a></td><td class="small">${c ? c.members.map(m => `${nm(m.user)} (${t(m.kind)})`).join('<br>') : '–'}</td></tr>`; }).join('')}</tbody></table></div>` : empty()}</section>`;
}

function reports() {
  const u = me(), fixed = ['coordinator', 'hod'].includes(u.primary) ? u.dept : null, d = fixed || ctx.filter.rdept || '', k = S.kpis(d || undefined), ps = S.visibleProjects().filter(p => !d || p.dept === d);
  const escs = X().escalations.filter(e => { const p = X().projects.find(x => x.id === e.pid); return p && (!d || p.dept === d); }).slice(-12).reverse();
  return `<div class="head"><h1>${t('reports')}</h1><p>${d ? deptName(d) : t('all')}</p></div>
  ${fixed ? '' : `<div class="row" style="margin-bottom:12px">${[['', t('all')], ['ME', 'ME'], ['PE', 'PE'], ['BME', 'BME']].map(([v, l]) => `<button class="btn sm ${d === v ? 'primary' : ''}" data-act="rdept" data-d="${v}">${l}</button>`).join('')}</div>`}
  ${kpiTiles(k)}<div class="grid"><section class="card"><h2>${t('rubricAvg')}</h2>${S.CRITERIA.map(c => hbar(t('c_' + c.id), k.rubric[c.id])).join('')}</section>
  <section class="card"><h2>${t('soAtt')} <small>ABET EAC Criterion 3</small></h2>${[1, 2, 3, 4, 5, 6, 7].map(i => hbar(`SO${i}`, k.so[i])).join('')}</section></div>
  <div class="grid">${u.primary === 'dean' ? '' : stageChart(ps)}${loadCard(d)}</div>
  <section class="card"><h2>${t('escalations')}</h2>${escList(escs, true)}</section>
  ${u.primary === 'dean' ? '' : `<section class="card"><div class="row spread"><h2>${t('projects')}</h2><button class="btn sm" data-act="export" data-d="${d}">${t('export')}</button></div>${projTable(ps, { sup: 1 })}</section>`}`;
}

function templates() {
  const i = L() === 'ar' ? 2 : 1;
  return `<div class="head"><h1>${t('register')}</h1><p>${t('registerNote')}</p></div><section class="card"><div class="tablewrap"><table><thead><tr><th>${t('code')}</th><th>${t('title')}</th><th>${t('usedAt')}</th><th>${t('rev')}</th></tr></thead><tbody>${REGISTER.map(r => `<tr><td><kbd>${r[0]}</kbd></td><td>${esc(r[i])}</td><td class="nowrap"><span class="ltr">${r[3]}</span></td><td>0</td></tr>`).join('')}</tbody></table></div></section>`;
}

function inbox() {
  const u = me(), ns = X().notifications.filter(n => n.to === u.id).slice().reverse(), es = X().escalations.filter(e => e.to === u.id).slice().reverse();
  return `<div class="head"><h1>${t('inbox')}</h1><p>${t('channels')}</p></div>${es.length ? `<section class="card"><h2>${t('escalations')}</h2>${escList(es, true)}</section>` : ''}
  <section class="card"><div class="row spread"><h2>${t('feedback')}</h2>${ns.some(n => !n.read) ? `<button class="btn sm" data-act="readAll">${t('markRead')}</button>` : ''}</div>${ns.length ? `<ul class="list">${ns.slice(0, 60).map(n => { const p = X().projects.find(x => x.id === n.pid); return `<li>${n.read ? '' : badge('info', '')} ${esc(noteText(n))}<br><span class="small muted">${fd(n.at)}${p && S.canSee(u, p) ? ` · ${plink(p)}` : ''}</span></li>`; }).join('')}</ul>` : empty()}</section>`;
}

function admin() {
  const u = me(), a = X().audit.slice(-80).reverse(), set = X().settings;
  return `<div class="head"><h1>${t('admin')}</h1><p>${t('adminNote')}</p></div>
  <form class="card stack" data-form="settings"><h2>${t('settings')}</h2><div class="fields">${Object.keys(set).map(k => field(k, t('set_' + k), { type: 'number', min: 0, max: 100, v: set[k] })).join('')}</div><button class="btn primary">${t('save')}</button></form>
  ${u.primary === 'admin' ? `<section class="card"><h2>${t('users')} <small>${X().users.length}</small></h2><div class="tablewrap"><table><thead><tr><th>${t('who')}</th><th>${t('roles')}</th><th>${t('dept')}</th></tr></thead><tbody>${X().users.map(x => `<tr><td>${nm(x)}<br><span class="small muted ltr">${x.id}</span></td><td>${x.roles.map(r => roleName(r.role)).join(', ')}</td><td>${x.dept || '–'}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  <section class="card"><h2>${t('audit')} <small>${X().audit.length}</small></h2>${a.length ? `<div class="tablewrap"><table><thead><tr><th>${t('when')}</th><th>${t('who')}</th><th>${t('action')}</th><th>${t('object')}</th><th>${t('detail')}</th></tr></thead><tbody>${a.map(x => `<tr><td class="nowrap small"><span class="ltr">${esc(x.at)}</span></td><td>${x.user === 'system' ? 'system' : nm(x.user)}<br><span class="small muted">${x.role === 'system' ? '' : roleName(x.role)}</span></td><td><kbd>${esc(x.action)}</kbd></td><td><span class="ltr small">${esc(x.object)}</span></td><td class="small">${esc(x.detail)}</td></tr>`).join('')}</tbody></table></div>` : empty()}</section>`;
}

// ---------- demonstration panel ----------
function demoDialog() {
  const d = document.createElement('dialog'), order = ['student', 'supervisor', 'cosupervisor', 'coordinator', 'hod', 'committee', 'external', 'quality', 'dean', 'admin'];
  const us = X().users.filter(u => u.primary !== 'student' || X().projects.some(p => p.members.includes(u.id) && p.leader === u.id) || u.id === 's2').sort((a, b) => order.indexOf(a.primary) - order.indexOf(b.primary));
  d.innerHTML = `<h2>${t('viewAs')}</h2><div class="persona">${us.map(u => { const p = X().projects.find(x => x.members.includes(u.id)); return `<button data-act="persona" data-id="${u.id}" aria-pressed="${u.id === me().id}">${nm(u)}<small>${roleName(u.primary)}${u.dept ? ' · ' + u.dept : ''}${p ? ` · <span class="ltr">${p.id}</span>` : ''}</small></button>`; }).join('')}</div>
    <h2 style="margin-top:14px">${t('clock')}</h2><p class="small muted">${t('today')}: ${fd(X().today)}</p><div class="row" style="margin-top:6px">${[1, 7, 30].map(n => `<button class="btn sm" data-act="clock" data-n="${n}">${t('advance')} ${n} ${t('days')}</button>`).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="btn sm" data-act="offline">${ctx.simOffline ? t('goOnline') : t('goOffline')}</button><button class="btn sm" data-act="theme">${t('theme')}</button><button class="btn sm danger" data-act="reset">${t('reset')}</button><button class="btn sm primary" data-act="close">${t('close')}</button></div>`;
  document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal();
}
function flush() { if (offline() || !ctx.outbox.length) return; const keep = S.state().userId; let n = 0; for (const o of ctx.outbox) { try { S.switchUser(o.by); S.addLogbook(o.pid, o); n++; } catch { /* dropped: no longer permitted */ } } S.switchUser(keep); ctx.outbox = []; store.set(OUT, []); if (n) toast(t('online')); }
async function sha(file) { try { const b = await crypto.subtle.digest('SHA-256', await file.arrayBuffer()); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch { return ''; } }
function csv() { const d = ctx.exportDept, rows = [['project', 'department', 'title', 'stage', 'stage_state', 'status', 'days_late', 'progress_pct', 'supervisor', 'similarity_pct']]; S.visibleProjects().filter(p => !d || p.dept === d).forEach(p => rows.push([p.id, p.dept, p.title_en, p.stage, S.stageOf(p).state, p.status, S.lateness(p), S.progress(p), S.user(p.supervisor).name_en, (X().similarity[p.id] || {}).overall ?? ''])); return rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n'); }
async function exportCsv() {
  const data = '﻿' + csv(), filename = `gpms-projects-${X().today}.csv`;
  try { if (window.claude && window.claude.use) { const dl = await window.claude.use('downloads'); await dl.save({ filename, data }); return toast(t('exported')); } } catch { /* fall through */ }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' })); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); toast(t('exported')); if (window.top === window) return; } catch { /* fall through */ }
  const d = document.createElement('dialog'); d.innerHTML = `<h2>${t('export')}</h2><textarea dir="ltr" style="min-height:220px" readonly>${esc(csv())}</textarea><p style="margin-top:8px"><button class="btn primary" data-act="close">${t('close')}</button></p>`; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal();
}

// ---------- actions ----------
const acts = {
  lang: () => S.setLang(L() === 'ar' ? 'en' : 'ar'), demo: () => { demoDialog(); return false; }, close: e => { e.closest('dialog').close(); return false; },
  persona: e => { S.switchUser(e.dataset.id); e.closest('dialog').close(); location.hash = '#home'; }, clock: e => { S.advanceClock(+e.dataset.n); e.closest('dialog').close(); },
  offline: e => { ctx.simOffline = !ctx.simOffline; e.closest('dialog').close(); flush(); }, theme: () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light'; try { localStorage.setItem('gpms.theme', r.dataset.theme); } catch { /* private mode */ } return false; },
  reset: e => { store.del(KEY); store.del(OUT); ctx.outbox = []; const lang = L(); S.init(buildSeed(), s => store.set(KEY, s)); S.runDailyJob(); S.setLang(lang); e.closest('dialog').close(); location.hash = '#home'; },
  submitStage: e => { S.submitStage(e.dataset.pid); toast(t('s_submitted')); }, verifyEthics: e => S.verifyEthics(e.dataset.pid), signLog: e => S.signLogbook(e.dataset.id, !!e.dataset.ok), confirmMeeting: e => S.confirmMeeting(e.dataset.id),
  approveCommittee: e => S.approveCommittee(e.dataset.pid), conflict: e => { S.declareConflict(e.dataset.pid); location.hash = '#home'; }, verifyCorr: e => S.verifyCorrection(e.dataset.pid, e.dataset.id), verifyIdx: e => S.verifyIndexing(e.dataset.pid), agreeAuthor: e => S.agreeAuthorship(e.dataset.pid),
  ack: e => S.ackEscalation(e.dataset.id), title: e => S.decideTitle(e.dataset.id, e.dataset.to), rdept: e => { ctx.filter.rdept = e.dataset.d; }, readAll: () => { X().notifications.forEach(n => { if (n.to === me().id) n.read = true; }); S.audit('inbox_read', me().id); store.set(KEY, X()); },
  export: e => { ctx.exportDept = e.dataset.d; exportCsv(); return false; },
};
const forms = {
  gsearch: (f) => { Object.assign(ctx.filter, { q: f.q || '', dept: '', status: '' }); location.hash = '#projects'; },
  filter: (f) => Object.assign(ctx.filter, { q: f.q || '', dept: f.dept || '', status: f.status || '' }),
  review: (f, el) => { const n = S.proj(el.dataset.pid).stage; S.reviewStage(el.dataset.pid, { decision: f.decision, comments: f.comments || '', minute: f.minute || '', judgment: f.judgment || '', ticks: Array.from({ length: S.CHECK_COUNT[n] }, (_, i) => f['tick' + i] === 'on') }); toast(t('record')); },
  extend: (f, el) => S.extendDeadline(el.dataset.pid, +f.days, f.reason), ethics: (f, el) => S.recordEthics(el.dataset.pid, f), similarity: (f, el) => S.recordSimilarity(el.dataset.pid, { tool: f.tool, overall: +f.overall, single: +f.single }), declare: (f, el) => S.signDeclaration(el.dataset.pid, f), archive: (f, el) => S.saveArchive(el.dataset.pid, f),
  logbook: (f, el) => { const pid = el.dataset.pid, row = { ...f, week: +f.week, id: 'l_' + Date.now().toString(36), at: X().today, by: me().id, pid }; store.del(DRAFT + 'log_' + pid); delete mem['log_' + pid];
    if (offline()) { if (!f.work) throw new S.RuleError('fields_required'); ctx.outbox.push(row); store.set(OUT, ctx.outbox); toast(t('pendingSync')); } else S.addLogbook(pid, row); },
  meeting: (f, el) => S.addMeeting(el.dataset.pid, f), risk: (f, el) => S.addRisk(el.dataset.pid, f), comment: (f, el) => S.addComment(el.dataset.pid, f.body),
  committee: (f, el) => S.proposeCommittee(el.dataset.pid, [{ user: f.chair, kind: 'chair' }, { user: f.examiner, kind: 'examiner' }, { user: f.external, kind: 'external' }]),
  slot: (f, el) => S.scheduleDefense(el.dataset.pid, f), score: (f, el, go) => { const v = Object.fromEntries(S.CRITERIA.map(c => [c.id, f[c.id] === '' ? undefined : +f[c.id]])); S.saveScore(el.dataset.pid, v, go === 'submit'); toast(go === 'submit' ? t('scoreLocked') : t('draftSaved')); },
  moderate: (f, el) => S.moderate(el.dataset.pid, f.note), decide: (f, el) => S.decideDefense(el.dataset.pid, { decision: f.decision, corrections: (f.corrections || '').split('\n').map(x => x.trim()).filter(Boolean) }),
  paper: (f, el) => { const pa = X().papers[el.dataset.pid], patch = { venue: f.venue, indexing: f.indexing, apc: f.apc, weeks: f.weeks, doi: f.doi }; if (f.novelty !== undefined) patch.novelty = +f.novelty; if (f.venue !== pa.venue) patch.verified = false; S.updatePaper(el.dataset.pid, patch); },
  credit: (f, el) => S.setCredit(el.dataset.pid, el.dataset.user, S.CREDIT.filter((_, i) => f['r' + i] === 'on')), paperState: (f, el) => S.setPaperState(el.dataset.pid, f.state),
  propose: f => { const u = me(), sim = S.similarTitles(f.title_en + ' ' + f.title_ar); S.proposeTitle({ title_en: f.title_en, title_ar: f.title_ar, summary: f.summary, dept: u.dept || f.dept, source: f.source, partner: f.partner, ethics: f.ethics === 'on', type: 'design', so: [1, 2, 3] }); toast(sim.length ? `${t('similarWarn')}: ${sim.length}` : t('t_submitted')); },
  assign: f => { const p = S.assignProject({ titleId: f.titleId, leader: f.leader, members: [f.m2, f.m3].filter(Boolean), supervisor: f.supervisor, override: f.override || '' }); location.hash = '#project-' + p.id; },
  settings: f => { Object.keys(X().settings).forEach(k => { if (+f[k] !== X().settings[k]) S.setSetting(k, f[k]); }); toast(t('save')); },
};
function run(fn) { try { const r = fn(); if (r !== false) render(); } catch (e) { if (e instanceof S.RuleError) toast(errText(e), true); else { console.error(e); toast(String(e.message || e), true); } } }
document.addEventListener('click', ev => { const el = ev.target.closest('[data-act]'); if (!el || !acts[el.dataset.act]) return; ev.preventDefault(); run(() => acts[el.dataset.act](el)); });
document.addEventListener('submit', ev => { const el = ev.target.closest('[data-form]'); if (!el) return; ev.preventDefault(); const f = Object.fromEntries(new FormData(el).entries()); run(() => forms[el.dataset.form](f, el, ev.submitter && ev.submitter.value)); });
document.addEventListener('input', ev => { const el = ev.target.closest('[data-draft]'); if (!el) return; const f = Object.fromEntries(new FormData(el).entries()); mem[el.dataset.draft] = f; store.set(DRAFT + el.dataset.draft, f); });
document.addEventListener('change', async ev => { const el = ev.target; if (!el.matches || !el.matches('[data-upload]') || !el.files[0]) return; const file = el.files[0], hash = await sha(file); run(() => { S.uploadDocument(el.dataset.pid, +el.dataset.stage, el.dataset.kind, { name: file.name, size: file.size, sha256: hash }); toast(`${t('upload')}: ${file.name}`); }); });
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); const m = document.getElementById('main'); if (m) m.focus({ preventScroll: true }); });
window.addEventListener('online', () => { flush(); render(); }); window.addEventListener('offline', render);
// Offline shell: registered only where service workers are allowed (not inside an embedded preview).
try { if ('serviceWorker' in navigator && window.top === window && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch { /* embedded preview */ }
render();
