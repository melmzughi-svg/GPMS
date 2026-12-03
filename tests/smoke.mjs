// Browser smoke test: opens every screen as every persona in both languages and fails on any script error.
import { createRequire } from 'module';
const require = createRequire(process.env.PW_PATH || import.meta.url);
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8765/', shots = process.argv[3];
const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, executablePath: process.env.CHROME || undefined });
const errors = []; let screens = 0;
const page = await b.newPage({ viewport: { width: 390, height: 800 } });
page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/fonts|net::ERR/.test(m.text())) errors.push(m.text()); });
await page.goto(base); await page.waitForSelector('.top');
const info = await page.evaluate(async () => { const S = await import('./js/store.js'); return { users: S.state().users.map(u => u.id), projects: S.state().projects.map(p => p.id) }; });
const tabs = ['overview', 'stages', 'documents', 'logbook', 'meetings', 'plan', 'comments', 'defense', 'paper'];
for (const lang of ['ar', 'en']) for (const u of info.users) {
  await page.evaluate(async ([u, lang]) => { const S = await import('./js/store.js'); S.switchUser(u); S.setLang(lang); location.hash = '#home'; window.dispatchEvent(new HashChangeEvent('hashchange')); }, [u, lang]);
  const routes = ['home', 'dashboard', 'progress', 'projects', 'titles', 'schedule', 'reports', 'templates', 'inbox', 'admin'];
  const vis = await page.evaluate(async () => { const S = await import('./js/store.js'); return S.visibleProjects().map(p => p.id); });
  for (const p of vis) for (const t of tabs) routes.push(`project-${p}-${t}`);
  for (const r of routes) { await page.evaluate(r => { location.hash = '#' + r; window.dispatchEvent(new HashChangeEvent('hashchange')); }, r); screens++;
    const bad = await page.evaluate(() => { const m = document.getElementById('main'); return !m ? 'no main' : /undefined|\[object Object\]|NaN/.test(m.innerText) ? m.innerText.match(/.{0,60}(undefined|\[object Object\]|NaN).{0,40}/)[0] : document.documentElement.scrollWidth > innerWidth + 2 ? 'horizontal overflow ' + document.documentElement.scrollWidth : ''; });
    if (bad) errors.push(`${lang} ${u} ${r}: ${bad}`); }
}
if (shots) { const shot = async (u, lang, r, name, w = 390) => { await page.setViewportSize({ width: w, height: 844 }); await page.evaluate(async ([u, lang, r]) => { const S = await import('./js/store.js'); S.switchUser(u); S.setLang(lang); location.hash = '#' + r; window.dispatchEvent(new HashChangeEvent('hashchange')); }, [u, lang, r]); await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };
  await shot('s1', 'ar', 'home', 'student-ar'); await shot('cooME', 'en', 'home', 'coordinator-en', 1200); await shot('com1', 'ar', 'project-BME-2627-001-defense', 'defense-ar'); await shot('sup2', 'en', 'project-ME-2627-003-stages', 'stages-en', 1200); await shot('qo', 'ar', 'reports', 'reports-ar', 1200); }
await b.close();
console.log(`${screens} screens opened, ${errors.length} problems`); errors.slice(0, 25).forEach(e => console.log(' -', e)); process.exit(errors.length ? 1 : 0);
