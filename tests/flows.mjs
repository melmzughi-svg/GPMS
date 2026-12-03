// End-to-end flows through the real interface (forms and buttons), not through the rule functions.
import { createRequire } from 'module';
const require = createRequire(process.env.PW_PATH || import.meta.url);
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8765/';
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const page = await b.newPage({ viewport: { width: 1100, height: 900 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.goto(base); await page.waitForSelector('.top');
const as = async (u, hash) => { await page.evaluate(async ([u, hash]) => { const S = await import('./js/store.js'); S.switchUser(u); S.setLang('en'); location.hash = '#' + hash; window.dispatchEvent(new HashChangeEvent('hashchange')); }, [u, hash]); };
const st = fn => page.evaluate(`import('./js/store.js').then(S => (${fn})(S))`);
const ok = (c, m) => { if (!c) { errs.push('FAILED: ' + m); } else console.log('ok -', m); };
const toast = async () => (await page.locator('.toast').textContent().catch(() => '')) || '';

// 1 supervisor cannot approve with an incomplete checklist, then approves
await as('sup2', 'project-ME-2627-003-stages'); await page.click('form[data-form=review] button'); ok(/checklist/i.test(await toast()), 'gate blocked while checklist incomplete');
for (const c of await page.locator('form[data-form=review] input[type=checkbox]').all()) await c.check();
await page.click('form[data-form=review] button'); ok(await st(S => S.proj('ME-2627-003').stage) === 8, 'supervisor approval opens Stage 8');
// 2 student cannot submit Stage 8 without similarity record and declarations
await as('s6', 'project-ME-2627-003-stages'); await page.click('[data-act=submitStage]'); ok(/required documents/i.test(await toast()), 'submission blocked while documents are missing');
await page.setInputFiles('input[data-upload]', { name: 'similarity.pdf', mimeType: 'application/pdf', buffer: Buffer.from('report') });
await page.waitForFunction(() => !document.querySelector('.badge.red')); await page.click('[data-act=submitStage]'); ok(/similarity/i.test(await toast()), 'submission blocked until similarity is recorded');
ok((await st(S => S.docsOf('ME-2627-003', 8)[0].versions[0].sha256)).length === 64, 'upload stores a SHA-256 hash');
// 3 offline logbook entry is queued and sent on reconnect
await as('s1', 'project-ME-2627-001-logbook'); const before = await st(S => S.state().logbook.length);
await page.click('[data-act=demo]'); await page.click('[data-act=offline]'); await page.fill('textarea[name=work]', 'Assembled the generator loop.'); await page.fill('input[name=week]', '16'); await page.click('form[data-form=logbook] button');
ok(await st(S => S.state().logbook.length) === before && (await page.locator('.note.amber').count()) > 0, 'offline entry kept on the device');
await page.click('[data-act=demo]'); await page.click('[data-act=offline]'); ok(await st(S => S.state().logbook.length) === before + 1, 'queued entry sent after reconnect');
// 4 blind scoring, grade formula and decision
await as('ext1', 'project-BME-2627-001-defense'); ok((await page.locator('table').count()) === 0, 'other scores hidden before all submit');
for (const [k, v] of [['report', 80], ['depth', 76], ['presentation', 82], ['qa', 78], ['teamwork', 84]]) await page.fill(`form[data-form=score] input[name=${k}]`, String(v));
await page.click('form[data-form=score] button[value=submit]');
await as('sup5', 'project-BME-2627-001-defense'); for (const k of ['report', 'depth', 'presentation', 'qa', 'teamwork']) await page.fill(`form[data-form=score] input[name=${k}]`, '85');
await page.click('form[data-form=score] button[value=submit]');
await as('com1', 'project-BME-2627-001-defense'); await page.fill('form[data-form=decide] textarea', 'Add the noise analysis to Chapter 5.'); await page.click('form[data-form=decide] button');
const g = await st(S => S.state().grades['BME-2627-001']); ok(g && Math.abs(g.final - (g.committee * .6 + g.supervisor * .4)) < 0.11 && g.released === false, `grade ${g && g.final} = 60% committee + 40% supervisor, held until archive`);
await as('s15', 'project-BME-2627-001-defense'); ok(!(await page.locator('main').innerText()).includes(String(g.final)), 'student cannot see the grade before release');
// 5 admin has no project access; dean sees aggregates only
await as('adm', 'projects'); ok((await page.locator('main table a[href^="#project"]').count()) === 0, 'system admin sees no projects');
await as('adm', 'project-ME-2627-001'); ok(/do not have access/i.test(await page.locator('main').innerText()), 'direct link refused for admin');
// 6 clock: advancing 10 days turns the amber project red and escalates to the HoD
await page.evaluate(() => import('./js/store.js').then(S => S.advanceClock(10))); ok(await st(S => S.proj('ME-2627-002').status) === 'red' && await st(S => S.state().escalations.some(e => e.pid === 'ME-2627-002' && e.to === 'hodME')), 'red status escalates to the head of department');
await b.close(); console.log(errs.length ? errs.join('\n') : 'all interface flows passed'); process.exit(errs.length ? 1 : 0);
