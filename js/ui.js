// Small rendering helpers shared by all screens.
import * as S from './store.js';
import { T, STAGE_NAMES, ERR, NOTE, DOCK } from './i18n.js';

export const L = () => S.state().lang;
export const t = k => T[L()][k] ?? T.en[k] ?? k;
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nm = x => { const u = typeof x === 'string' ? S.user(x) : x; return u ? esc(L() === 'ar' ? u.name_ar : u.name_en) : '–'; };
export const title = p => esc(L() === 'ar' ? p.title_ar : p.title_en);
export const stName = n => esc(STAGE_NAMES[L()][n]);
export const docName = k => esc(DOCK[L()][k] || k);
export const fd = iso => { if (!iso) return '–'; try { return new Intl.DateTimeFormat(L() === 'ar' ? 'ar-LY-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso.slice(0, 10) + 'T00:00:00Z')); } catch { return iso; } };
export const n1 = v => v === null || v === undefined || Number.isNaN(v) ? '–' : (Math.round(v * 10) / 10).toString();
export const pc = v => v === null || v === undefined ? '–' : n1(v) + '%';
export const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;
export const rag = p => badge(p.status, t(p.status));
export const stateBadge = s => badge({ approved: 'green', open: 'info', submitted: 'amber', endorsed: 'amber', rejected: 'red', locked: '' }[s] || '', t('s_' + s));
export const roleName = r => t('r_' + r);
export const deptName = d => d ? t('d_' + d) : '';
export const errText = e => { const m = ERR[L()][e.code] || ERR.en[e.code] || e.message; let info = ''; if (e.code === 'missing_docs') info = ' ' + e.info.map(k => DOCK[L()][k] || k).join(L() === 'ar' ? '، ' : ', '); else if (e.code === 'load_limit' || e.code === 'room_clash') info = ' ' + e.info; return m + info; };
export const noteText = n => (NOTE[L()][n.key] || n.key) + (['reminder'].includes(n.key) ? ' ' + n.extra : '');
export const bar = v => `<div class="bar" role="img" aria-label="${Math.round(v)}%"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
export const hbar = (label, v, max = 100, shown = n1(v)) => `<div class="hbar"><span>${label}</span>${bar(v === null ? 0 : v / max * 100)}<span class="num">${shown}</span></div>`;
export const opt = (v, label, sel) => `<option value="${esc(v)}"${sel === v ? ' selected' : ''}>${label}</option>`;
export const field = (name, label, o = {}) => `<div class="${o.wide ? 'wide' : ''}"><label for="f_${name}${o.k || ''}">${label}</label>${o.area ? `<textarea id="f_${name}${o.k || ''}" name="${name}" ${o.req ? 'required' : ''} ${o.dir ? `dir="${o.dir}"` : ''}>${esc(o.v || '')}</textarea>` : `<input id="f_${name}${o.k || ''}" name="${name}" type="${o.type || 'text'}" value="${esc(o.v ?? '')}" ${o.req ? 'required' : ''} ${o.min !== undefined ? `min="${o.min}"` : ''} ${o.max !== undefined ? `max="${o.max}"` : ''} ${o.step ? `step="${o.step}"` : ''} ${o.dir ? `dir="${o.dir}"` : ''}>`}</div>`;
export const select = (name, label, options, sel, o = {}) => `<div class="${o.wide ? 'wide' : ''}"><label for="f_${name}${o.k || ''}">${label}</label><select id="f_${name}${o.k || ''}" name="${name}">${options.map(([v, l]) => opt(v, l, sel)).join('')}</select></div>`;
export const empty = () => `<p class="muted small">${t('empty')}</p>`;
export const plink = (p, tab = '') => `<a href="#project-${p.id}${tab ? '-' + tab : ''}">${title(p)}</a>`;
