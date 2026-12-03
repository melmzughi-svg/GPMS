# GPMS – نظام إدارة وجودة مشاريع التخرج
### Graduation Project Management & Quality System

**كلية الهندسة – جامعة طرابلس، ليبيا** · Faculty of Engineering, University of Tripoli, Libya

🔗 **تجربة مباشرة / Live demo:** https://melmzughi-svg.github.io/GPMS/
📄 نسخة الملف الواحد / Single-file build: https://melmzughi-svg.github.io/GPMS/GPMS-standalone.html

---

## العربية

### ما هو GPMS؟
نظام ويب ثنائي اللغة (عربي من اليمين لليسار / إنجليزي) لإدارة مشاريع التخرج في أقسام الهندسة الميكانيكية وهندسة النفط والهندسة الطبية، من اقتراح العنوان حتى اعتماد الرسالة النهائية وتحويلها إلى ورقة بحثية منشورة.

- **13 مرحلة (0 إلى 12) و12 بوابة اعتماد**: لا تُفتح مرحلة قبل اعتماد سابقتها، ولا تُقدَّم مرحلة دون وثائقها المطلوبة.
- **11 دوراً** لكل منها لوحته وصلاحياته: طالب، قائد فريق، مشرف، مشرف مشارك، منسق القسم، عضو لجنة المناقشة، رئيس القسم، مكتب الجودة، مدير النظام، ممتحن خارجي، العميد.
- بنك العناوين، سجل الأسبوعي الموقّع من المشرف، محاضر الاجتماعات، سجل المخاطر، رفع الوثائق مع سجل الإصدارات.
- موافقة لجنة الأخلاقيات، سجل نسبة التشابه، وإقرار استخدام الذكاء الاصطناعي.
- جدولة المناقشات مع كشف تعارض القاعات والأشخاص، والتقييم المعمّى بالمعايير (Rubrics)، وحساب الدرجة النهائية.
- وحدة الورقة البحثية: مؤشر الجاهزية، اختيار المجلة، أدوار CRediT، وتتبع حالة النشر.
- حالات أخضر/كهرماني/أحمر مع التصعيد التلقائي، سجل تدقيق كامل، مؤشرات أداء، وتصدير CSV.
- تصميم للهاتف أولاً، وضع داكن وفاتح، ويعمل دون اتصال (PWA).

### طريقة التشغيل
- **أسهل طريقة:** افتح الرابط https://melmzughi-svg.github.io/GPMS/ من أي متصفح (هاتف أو حاسوب).
- **دون إنترنت:** حمّل الملف `GPMS-standalone.html` وافتحه مباشرة بالنقر المزدوج.
- **على جهازك:** لا يحتاج النظام إلى بناء أو مكتبات:
  ```bash
  python3 -m http.server 8080
  # ثم افتح http://localhost:8080
  ```
  ملاحظة: فتح `index.html` مباشرة من القرص يتوقف عند "Loading" لأن المتصفح يمنع وحدات JavaScript عبر `file://`. استخدم الخادم المحلي أو ملف `GPMS-standalone.html`.

اضغط على الاسم أعلى الشاشة لتبديل الدور، أو تقديم التاريخ، أو محاكاة انقطاع الإنترنت، أو إعادة ضبط البيانات.

### ⚠️ وضع العرض التجريبي
النظام يعمل حالياً في **وضع العرض التجريبي**:
- البيانات تُحفظ في **متصفحك فقط** (`localStorage`) ولا تُرسل إلى أي خادم، ولا يراها أي مستخدم آخر.
- الملفات المرفوعة لا تُخزَّن فعلياً (يُحفظ الاسم والحجم والبصمة فقط)، والإشعارات لا تُرسل.
- البيانات الموجودة تجريبية (3 أقسام، 10 مشاريع، 39 مستخدماً) وجميع الأسماء خيالية.
- **لا تُدخل بيانات طلاب حقيقية** في هذه النسخة.

### ربط قاعدة البيانات (Supabase)
قاعدة البيانات الإنتاجية مكتوبة ومختبرة في مجلد `supabase/` لكنها غير موصولة بالواجهة بعد:
1. أنشئ مشروع Supabase باسم الكلية، ثم نفّذ الملفات `01_schema.sql` ثم `02_policies.sql` ثم `03_reference_data.sql` في محرر SQL بهذا الترتيب.
2. أنشئ المستخدمين عبر Supabase Auth، وأضف لكل مستخدم صفاً في جدول `users` وأدواره في `role_assignments`.
3. جدول المهمة اليومية `select run_daily_status();` عبر `pg_cron` الساعة 05:00 UTC (07:00 بتوقيت طرابلس).
4. استبدل طبقة الحفظ في `js/store.js` (الدالتين `init` و`persist`) باستدعاءات عميل Supabase.
5. أنشئ حاوية تخزين خاصة (Storage bucket) لملفات الرسائل وأضف استدعاء الرفع في `uploadDocument`.
6. أضف رابط الموقع في إعدادات Supabase Auth.
7. اربط البريد الإلكتروني وبوت Telegram بجدول `notifications` عبر Edge Function.

🔒 **لا ترفع أي مفاتيح إلى هذا المستودع.** المستودع عام؛ ضع `SUPABASE_URL` والمفتاح العام (anon key) في ملف إعدادات غير مُتتبَّع أو في متغيرات بيئة الاستضافة، ولا تستخدم مفتاح `service_role` في الواجهة إطلاقاً.

---

## English

### What is GPMS?
A bilingual (Arabic RTL / English) web system that manages graduation projects in Mechanical, Petroleum and Biomedical Engineering, from title proposal to the approved final thesis and its conversion into a published research paper.

- **13 stages (0–12) with 12 approval gates**: a stage cannot open until the previous one is approved, and cannot be submitted without its required documents.
- **11 roles**, each with its own dashboard and permissions.
- Title bank, supervisor-signed weekly logbook, meeting minutes, risk register, versioned uploads.
- Ethics approval, similarity record and AI-use declaration.
- Defense scheduling with room/person clash detection, blind rubric scoring and grade calculation.
- Research paper module: readiness score, venue selection, CRediT roles, submission tracking.
- Green/amber/red status with automatic escalation, full audit trail, KPIs, CSV export.
- Mobile-first, light and dark themes, offline-capable (PWA).

### How to run
- **Easiest:** open https://melmzughi-svg.github.io/GPMS/ in any browser.
- **Offline:** download `GPMS-standalone.html` and double-click it.
- **Locally:** no build step and no dependencies:
  ```bash
  python3 -m http.server 8080
  # open http://localhost:8080
  ```
  Opening `index.html` straight from disk hangs on "Loading" because browsers block JavaScript modules over `file://`. Use a local server or `GPMS-standalone.html`.

Press the name at the top of the screen to switch persona, move the demo date forward, simulate a lost connection, or reset the sample data.

### ⚠️ Demo mode
The app currently runs in **demonstration mode**:
- All data stays **in your browser only** (`localStorage`). Nothing is sent to a server and no other user can see it.
- Uploaded files are not stored (name, size and hash only) and notifications are not sent.
- Sample data: 3 departments, 10 projects, 39 users. All names are fictional.
- **Do not enter real student data** in this demo.

### Supabase setup
The production database in `supabase/` is written and tested but not yet wired to the interface:
1. Create a Supabase project owned by the Faculty. Run `01_schema.sql`, `02_policies.sql`, `03_reference_data.sql` in the SQL editor, in that order.
2. Create users through Supabase Auth; add one row per user in `users` and their roles in `role_assignments`.
3. Schedule `select run_daily_status();` daily at 05:00 UTC with `pg_cron` (07:00 Tripoli time).
4. Replace the persistence layer of `js/store.js` (`init` and `persist`) with Supabase client calls. `record_gate_decision()` already exists in the database.
5. Create a private Storage bucket for thesis files and add the upload call in `uploadDocument`.
6. Set the site URL in Supabase Auth.
7. Connect the e-mail sender and Telegram bot to the `notifications` table with an Edge Function.

🔒 **Never commit keys to this repository.** It is public. Keep `SUPABASE_URL` and the public anon key in an untracked config file or the host's environment variables, and never use the `service_role` key in the front end.

---

## Structure / هيكل المشروع

```
index.html                 app shell (served by GitHub Pages)
GPMS-standalone.html       single-file build, works offline from disk
css/app.css                styles (RTL + LTR)
js/store.js                business rules and state (runs in Node for tests)
js/seed.js                 sample data
js/i18n.js                 Arabic and English text, checklists, document register
js/ui.js, js/app.js        rendering, routing, role dashboards
js/project.js              project workspace
sw.js, manifest.webmanifest  offline shell and install-to-home-screen
supabase/                  PostgreSQL schema (47 tables), RLS policies, reference data, tests
tests/                     rule, screen and flow tests
```

## Tests

```bash
node tests/rules.test.mjs                      # rule tests, no browser
node tests/smoke.mjs http://localhost:8080/    # every screen, every persona, both languages (Playwright)
node tests/flows.mjs http://localhost:8080/    # end-to-end flows (Playwright)
```

## Project team / فريق المشروع
Eng. Malik Elmizughi (project lead) · Eng. Moataz Fakah · Eng. Mohamed Elmzughi
