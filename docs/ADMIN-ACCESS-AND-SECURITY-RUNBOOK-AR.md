# دليل الإدارة والوصول والأمن — Alwaha-Pro

**تاريخ المراجعة:** 29 نوفمبر 2026  
**الغرض:** خريطة تشغيل آمنة للمشروع؛ ليست مخزن كلمات مرور أو مفاتيح.

> لا تضع كلمات مرور GitHub أو Supabase أو Android، أو رموز الاسترداد، أو ملفات keystore، أو قيم GitHub Actions Secrets في هذا الملف أو في حزمة التقارير. لا توجد طريقة آمنة لتسليم هذه القيم داخل ZIP.

## 1. خريطة المكونات

| المكوّن | المستودع / المعرف | الغرض |
|---|---|---|
| شفرة التطبيق والخادم | [Alwaha-Pro](https://github.com/nasreldinkbk09260-art/Alwaha-Pro) | المصدر، الواجهة، Android، Supabase migrations وEdge Functions |
| توزيع Android العام | [Alwaha-Pro-Distribution](https://github.com/nasreldinkbk09260-art/Alwaha-Pro-Distribution) | APK وSHA-256 وشهادة التوقيع المنشورة للجمهور |
| مشروع Supabase | `kjuixjdtqwcsnxefftrt` | قاعدة البيانات والمصادقة والتخزين وEdge Functions |
| الاستضافة العامة المستهدفة | Cloudflare Pages (الرابط النهائي قيد الإنشاء) | بناء مجلد dist من مستودع خاص؛ لا ينشر مستودع المصدر للجمهور |
| التطبيق العام | `pro.alwaha.app` | هوية Android العامة؛ الاسم `Alwaha-Pro` ومجلد الويب `dist` |
| تطبيق الإدارة | `pro.alwaha.admin` | تطبيق منفصل؛ تثبيته لا يمنح صلاحية إدارية |

## 2. حالة التحقق المؤرخة

- مستودع المصدر ما زال **Public**. مستودع التوزيع **Public**.
- إصدار التوزيع `v3.0.4-beta.1393` منشور في مستودع التوزيع، ويحتوي APK وملف SHA-256 وشهادة التوقيع.
- طلب الدمج [#36](https://github.com/nasreldinkbk09260-art/Alwaha-Pro/pull/36) ينقل إصدار Android وفاحص التحديث إلى مستودع التوزيع. لا يزال Draft وغير مدمج.
- فحص GitHub Actions رقم `46291752587` على commit `943be35ff4f2c2c181fc3fe218a6c4d4d6c4f404` اكتمل بنجاح. فحوص SQL والأمان والواجهات وبناء APK/AAB والتحقق من التوقيع نجحت؛ وظيفتا نشر الإصدار والموقع كانتا Skipped لأن الحدث Pull Request. لذلك لم يثبت هذا الفحص تحديث الموقع العام.
- بصمة شهادة التوقيع التي تحقق منها بناء CI: `41:d0:39:32:41:01:24:15:46:17:3f:19:6c:0f:78:1e:c2:3b:33:00:3c:a7:d7:be:2e:ca:5d:c3:29:a9:25:fb`. هذه بصمة شهادة البناء، وليست تحققًا من APK المثبت حاليًا على هاتف بعينه.
- مقارنة الفروع: `work` متباعد عن `main` (22 commit في اتجاه work و3 commits في اتجاه main)، و`release` متأخر عن `main` بثلاثة commits. توجد فروع تطوير/استعادة كثيرة؛ لا تحذفها قبل فرز كل فرع ومقارنته وحفظ ما يلزم.
- فحص أنماط البحث في ملفات الفرع الافتراضي لم يؤكد وجود قيمة سر فعلية. ظهرت مطابقة `sb_secret_` داخل regex لتنقية النصوص، ومطابقات `PRIVATE KEY`/ `service_role` في أسماء/اختبارات/صلاحيات. البحث لا يغطي كامل تاريخ Git أو كل أنظمة الأسرار.

## 2.1 فحص Supabase وStorage في 29 نوفمبر 2026

- المشروع `ACTIVE_HEALTHY`، على PostgreSQL 17.6.1.155 في منطقة EU North. ظهرت 34 طاولة في schema العام، وجميعها مع RLS مفعّل.
- ستة جداول إدارية/حساسة لا تحتوي سياسات RLS مباشرة: `admin_action_logs`, `app_settings`, `content_reports`, `support_tickets`, `user_blocks`, `user_consents`. فحص منح الصلاحيات لم يُظهر أي منح مباشر لـ`anon` أو `authenticated` أو `PUBLIC` لهذه الجداول؛ لذلك عدم وجود السياسات هنا متوافق مع منع وصول العميل المباشر، ولا تُنشأ سياسات للقراءة العامة.
- تحذير Auth فعلي: `auth_leaked_password_protection` — فحص كلمات المرور المسرّبة غير مفعّل. فعّله يدويًا من Supabase Dashboard → Authentication → Settings/Password Security بعد التحقق من إعدادات تسجيل الدخول. لا يمكن لتكامل الإدارة الحالي تغيير إعداد Auth هذا.
- وظائف Edge النشطة: `admin-api` v9 (JWT مطلوب)، `username-auth` v5 (JWT gateway غير مطلوب لأنه نقطة تسجيل/دخول عامة، وتتحقق داخليًا من POST وحجم الطلب واسم المستخدم وكلمة المرور وحدود المحاولات)، `support-tickets` v1 و`user-safety` v2 و`profile-update` v2 و`account-deletion` v2 و`call-config` v2 و`game-actions` v2 (جميعها تتطلب JWT). أسرار `SUPABASE_SERVICE_ROLE_KEY` تُقرأ من بيئة الخادم ولا توجد قيمة مفتاح مضمنة في ملفات الوظائف التي فُحصت.
- مستشار الأمن أعاد 6 ملاحظات INFO لغياب السياسات على الجداول أعلاه، وتحذيرًا واحدًا لتفعيل حماية كلمات المرور المسرّبة. مستشار الأداء أعاد ملاحظة FK واحدة بلا index، و25 index غير مستخدم حتى الآن، وتحذير سياسة UPDATE permissive متكرر واحد. مستشار الصحة لم يُظهر تنبيهات.
- Storage الحالي: `media` Public وبداخله 9 ملفات (6 صور avatars، وصورة post، وصورة product، وفيديو reel؛ مجموعها نحو 13.1 MB). هذه المسارات تبدو أصولًا اجتماعية عامة، لكنها متاحة لأي شخص يعرف رابط الملف لأن تنزيلات Public bucket تتجاوز فحص RLS. لا تضع صورًا أو وثائق خاصة داخل هذا bucket. `chat-media` Private وبداخله ملف واحد؛ سياسات الوصول تقيدها بالمالك/المشاركين. حاويات `avatars` و`posts` و`products` الحالية عامة لكنها فارغة.
- قائمة الحذف الثابتة القديمة في admin-api تحتوي 18 مسار اختبار، لكن أيًا من الملفات التسعة الحالية في `media` لا يطابق تلك القائمة. لا تشغّل تنظيف الوسائط القديمة على الملفات الحالية دون مراجعة كل مسار وموافقة صريحة.

## 2.2 تصنيف نتائج فحص أسرار Git التاريخي

- أضيف فحص Gitleaks شامل للتاريخ والفروع التي يجلبها CI باستخدام `fetch-depth: 0` و`--all`، مع إخفاء كامل القيم في السجلات.
- ظهرت 8 مطابقات تاريخية. بعد فحص الأسطر والقيم محليًا دون نشرها في المخرجات:
  - 4 مطابقات JWT هي مفتاح Supabase Legacy anon العام، وقد تحقق أن claim `role=anon` ومرجع المشروع `kjuixjdtqwcsnxefftrt`. هذا المفتاح مصمم للاستخدام العميل وليس Service Role؛ تظل حمايته معتمدة على RLS وقيود قاعدة البيانات.
  - 4 مطابقات `generic-api-key` هي أسماء مفاتيح تفضيلات محلية للواجهة (`ORDER_KEY` و`STACK_KEY` و`HIDDEN_KEY` و`POSITION_KEY` وما يرتبط بها)، ولا تحمل قيمة مصادقة.
- وُضعت بصمات الاستثناء الدقيقة فقط في `.gitleaksignore`؛ لم يُضف استثناء واسع لنوع JWT أو generic API key. أي قيمة جديدة أو fingerprint جديد سيظل يفشل فحص CI.
- هذه النتيجة لا تعني أن كل اعتماد خارجي أو كل محتوى تاريخي خالٍ من الأسرار؛ تظل مراجعة الأسرار على مستوى حساب GitHub وSupabase وCloudflare ومزودي TURN مطلوبة.

## 3. صلاحيات الإدارة داخل التطبيق

تطبيق الإدارة منفصل عن تطبيق الجمهور. تذكر وثائق الإدارة أن Edge Function `admin-api` تعمل مع `verify_jwt=true`، وأن التحقق من الجلسة وامتياز `public.users.is_admin` يجري على الخادم. تنزيل APK الإدارة وحده لا يمنح الصلاحيات.

الإجراءات الموثقة تشمل الملخص، المستخدمين، طلبات التوثيق، البلاغات، تذاكر الدعم، سجلات التدقيق وإعدادات الإدارة. لا تفترض أن وظائف غير موثقة متاحة، ولا تستخدم Service Role في المتصفح أو داخل APK. لا تضع اسم مستخدم إداري أو كلمة مروره في مستند عام.

## 4. جرد الأسرار — أسماء فقط، دون قيم

### GitHub Actions / Android signing

الأسماء التي يشير إليها workflow الحالي لمادة التوقيع: `KEYSTORE_BASE64`، `KEYSTORE_PASSWORD`، `KEY_ALIAS`، `KEY_PASSWORD`. يجب أن تبقى القيم في GitHub Actions Secrets فقط. لا يمكن قراءة قيم الأسرار عبر هذا التقرير، ولا يجوز نسخها إلى ZIP.

### النشر إلى مستودع التوزيع

المتغير المطلوب في PR #36 هو `DISTRIBUTION_REPO_TOKEN`. حالة وجوده لا يمكن تأكيدها عبر اتصال GitHub الحالي. أنشئ Fine-grained Personal Access Token محدودًا بمستودع `Alwaha-Pro-Distribution` فقط، وامنحه Contents: Read and write فقط، مع تاريخ انتهاء. خزّن قيمته في:
`Alwaha-Pro → Settings → Secrets and variables → Actions → New repository secret`
بالاسم الدقيق `DISTRIBUTION_REPO_TOKEN`. لا ترسل القيمة في المحادثة ولا تضعها في ZIP.

### Supabase

- مفتاح `anon/public` مخصص للاستخدام العميل وفق سياسات RLS؛ ليس كلمة مرور إدارية.
- مفتاح `service_role` وأي `sb_secret_...` يجب أن تبقى أسرار خادم/Edge Functions فقط. لا تنشرها ولا تضعها في Android أو JavaScript المرسل للمتصفح.
- راجع Supabase → Project Settings → API وEdge Functions → Secrets بنفسك؛ قيم الأسرار لا يمكن استخراجها أو إدراجها في تقرير آمن.

## 5. بوابات إلزامية قبل تحويل المصدر إلى Private

1. أضف `DISTRIBUTION_REPO_TOKEN` بصلاحية Contents: Read and write على مستودع `Alwaha-Pro-Distribution` فقط، ثم تأكد من أن بناء `main` ينشر APK وSHA-256 وشهادة التوقيع ويختبر تنزيلها دون تسجيل دخول.
2. أنشئ مشروع Cloudflare Pages باستخدام Git integration واربطه بمستودع `Alwaha-Pro` الخاص بعد تحويله إلى Private، أو اربطه مؤقتًا الآن وهو ما يزال عامًا. يدعم Cloudflare Pages الربط بمستودعات GitHub الخاصة. اختر الفرع الإنتاجي `main`، والجذر `/`، وأمر البناء `npm run build`، ومجلد الإخراج `dist`، وإصدار Node من ملف `.node-version`.
3. عطّل معاينات الفروع العامة أو احمها عبر Cloudflare Access؛ لا تعرض إصدارات PR غير المعتمدة على روابط معاينة عامة. اسمح بنشر الإنتاج من `main` فقط.
4. بعد أول نشر، افتح رابط `*.pages.dev` من نافذة غير مسجلة، واختبر التطبيق والصفحات الرسمية والتسجيل والدخول والروابط وسياسة الخصوصية وشروط الاستخدام وتنزيل APK. أضف نطاق Cloudflare الجديد إلى Supabase Auth URL Configuration وRedirect URLs قبل إزالة النطاق القديم.
5. افحص كامل تاريخ Git وكل الفروع والحزم والـArtifacts بحثًا عن أسرار. أي سر حقيقي في التاريخ يُعامل كمكشوف ويُدوّر. نتائج البحث النصي المحدود لا تثبت خلو التاريخ بالكامل.
6. بعد تحقق Cloudflare والتوزيع العام، غيّر مستودع المصدر إلى Private. لا تحذف أي فرع قبل فرزه. أعد اختبار النشر من `main` بعد الخصوصية.
7. حدّث الرابط المختصر `is.gd` وأي روابط خارجية لتشير إلى نطاق Cloudflare الجديد؛ لا يمكن تحويل الرابط تلقائيًا قبل معرفة العنوان النهائي.

## 6. إعدادات حساب GitHub المطلوبة يدويًا

- فعّل المصادقة الثنائية للحساب المالك، واستخدم Passkey أو مفتاح أمان، واحتفظ برموز الاسترداد في خزنة خارجية آمنة.
- فعّل Secret scanning وPush protection وPrivate vulnerability reporting إذا كانت متاحة للخطة.
- فعّل قواعد حماية `main` و`release`: منع push المباشر، وفرض Pull Request، وفحوص الحالة الناجحة، ومنع force-push والحذف. فعّل مراجعة CODEOWNERS بعد التأكد من وجود مراجع آخر إذا كان ذلك مطلوبًا.
- اجعل صلاحيات GITHUB_TOKEN الافتراضية Read-only، وقلّص صلاحيات كل job إلى الحد المطلوب. راجع صلاحيات بيئة النشر وأي موافقات مطلوبة.
- راجع قائمة Collaborators/Teams وDeploy keys وOAuth/GitHub Apps وActions Secrets وEnvironments دوريًا، وأزل أي وصول غير معروف.

## 6.1 روابط الإدارة المباشرة

### GitHub — المصدر والتوزيع

- مستودع المصدر: https://github.com/nasreldinkbk09260-art/Alwaha-Pro
- مستودع التوزيع العام: https://github.com/nasreldinkbk09260-art/Alwaha-Pro-Distribution
- سجل البناء والاختبارات: https://github.com/nasreldinkbk09260-art/Alwaha-Pro/actions
- أسرار Actions (للمالك فقط): https://github.com/nasreldinkbk09260-art/Alwaha-Pro/settings/secrets/actions
- حماية الفروع: https://github.com/nasreldinkbk09260-art/Alwaha-Pro/settings/branches
- ميزات الأمن: https://github.com/nasreldinkbk09260-art/Alwaha-Pro/settings/security_analysis
- إعداد الموقع الحالي في GitHub Pages (سيُوقف بعد الانتقال الناجح): https://github.com/nasreldinkbk09260-art/Alwaha-Pro/settings/pages
- لوحة Cloudflare لإعداد Pages: https://dash.cloudflare.com/
- طلب فصل التوزيع رقم 36: https://github.com/nasreldinkbk09260-art/Alwaha-Pro/pull/36
- إصدارات Android العامة: https://github.com/nasreldinkbk09260-art/Alwaha-Pro-Distribution/releases

### Supabase — الخلفية وقاعدة البيانات

- لوحة المشروع: https://supabase.com/dashboard/project/kjuixjdtqwcsnxefftrt
- Auth users: https://supabase.com/dashboard/project/kjuixjdtqwcsnxefftrt/auth/users
- إعدادات Auth وكلمات المرور: https://supabase.com/dashboard/project/kjuixjdtqwcsnxefftrt/auth/providers
- Storage buckets: https://supabase.com/dashboard/project/kjuixjdtqwcsnxefftrt/storage/buckets
- Edge Functions: https://supabase.com/dashboard/project/kjuixjdtqwcsnxefftrt/functions
- Database tables: https://supabase.com/dashboard/project/kjuixjdtqwcsnxefftrt/editor

هذه الروابط تفتح واجهات الإدارة بعد أن يسجل المالك الدخول إلى حسابه؛ لا تحتوي على جلسة أو كلمة مرور أو صلاحية دخول بذاتها. لا تشارك جلسة المتصفح أو رموز الاسترداد مع أي شخص.

## 6.2 ترخيص المشروع وحماية الملكية

- تم توثيق أن الكود الأصلي للمشروع خاص وجميع الحقوق محفوظة، وتحديث بيانات الحزمة الجذرية وحزمة الإدارة إلى `UNLICENSED` على فرع طلب الدمج.
- تم إعداد اختبار `audit:proprietary-license` للتأكد من عدم عودة تصريح MIT في بيانات المشروع، ومن بقاء تراخيص MIT/Apache الخاصة بالمكونات الخارجية.
- لا يعني `UNLICENSED` أن مستودع GitHub أصبح Private؛ هذان إعدادان منفصلان. تحويل المستودع إلى Private يتطلب إجراءً مستقلاً من إعدادات GitHub.
- التغييرات الجديدة لا تلغي حقوق أي طرف قد يكون حصل على نسخة أو اعتمادًا قانونيًا سابقًا. GitHub يوضح أن النسخ العامة المتفرعة تبقى عامة ومنفصلة بعد التحويل إلى Private؛ كما يتيح شروط الخدمة مشاهدة المستودع العام وتفريعه أثناء بقائه عامًا. لا يوجد سحب تقني مضمون للنسخ المحلية أو الأرشيفات السابقة.
- قبل إطلاق بيع تجاري، اجمع اتفاقيات المساهمين وحقوق الأصول والخطوط والصوتيات والصور والاعتمادات في مراجعة ملكية موثقة.

## 6.3 تشغيل الموقع العام من مصدر خاص عبر Cloudflare

- مستودع المصدر يبقى خاصًا؛ Cloudflare Pages يصل إليه عبر Git integration. لا يلزم إنشاء مستودع شفرة عام إضافي.
- اضبط المشروع كما يلي: Root directory `/`، Production branch `main`، Build command `npm run build`، Output directory `dist`، Node `24.18.0` حسب `.node-version`.
- اربط GitHub عبر Cloudflare Workers & Pages app وحدد مستودع Alwaha-Pro فقط، لا تمنح Cloudflare وصولًا إلى كل مستودعات الحساب.
- عطّل نشر Preview للفروع أو احمِ الروابط بـCloudflare Access. معاينات PR ليست نسخة عامة معتمدة.
- رابط الموقع النهائي سيظهر بعد إنشاء المشروع، لذلك لا يوضع رابط تخميني في مستودع التوزيع. بعد إنشائه حدّث README العام والرابط المختصر وروابط Supabase Auth.
- GitHub Pages القديم قد يتوقف عند جعل مصدر الشفرة خاصًا على GitHub Free؛ لا تنفذ تحويل الخصوصية قبل نجاح اختبار الموقع البديل.

## 6.4 أوامر Termux النهائية

نفّذها بعد ربط Cloudflare Pages ونشره بنجاح، وبعد التأكد من وجود سر النشر باسمه فقط:

```bash
gh auth status
gh secret list --repo nasreldinkbk09260-art/Alwaha-Pro
gh repo view nasreldinkbk09260-art/Alwaha-Pro --json visibility --jq .visibility
```

يجب أن يظهر `DISTRIBUTION_REPO_TOKEN` ضمن أسماء الأسرار. لا تعرض قيمة أي Secret ولا ترسلها في المحادثة. ثم غيّر مستودع المصدر إلى Private:

```bash
gh repo edit nasreldinkbk09260-art/Alwaha-Pro --visibility private --accept-visibility-change-consequences
gh repo view nasreldinkbk09260-art/Alwaha-Pro --json visibility --jq .visibility
```

الأمر الأخير للتحقق يجب أن يعيد `PRIVATE`. هذه الخطوة لا تنفذها قبل أن يعمل عنوان Cloudflare العام من جلسة غير مسجلة. توثيق GitHub CLI يفرض العلم `--accept-visibility-change-consequences` عند تغيير الخصوصية، ويذكر عواقب منها فصل الـforks العامة وإزالة النجوم والمتابعين. 

### قواعد حماية الفروع بعد التحويل

من GitHub → Settings → Branches أنشئ Rule للمسارين `main` و`release`:
- Require a pull request before merging.
- Require status checks to pass (اختَر checks التي تظهر بعد نجاح run الجديد).
- Block force pushes وbranch deletion.
- لا تشترط موافقة مراجع مستقل إذا كان الحساب مالكًا واحدًا فقط ولا يوجد مراجع ثانٍ؛ استخدم فحص CI ومراجعة المالك بدل قفل الدمج.
- اجعل `work` فرع التطوير ولا تسمح له بالنشر العام.

لا يمكن تأكيد تفعيل هذه القواعد من تكامل GitHub الحالي؛ يجب أن تظهر في إعدادات المستودع بعد ضبطها.

## 7. المسار التشغيلي المقترح

- `work`: تطوير واختبارات داخلية.
- `release`: تكامل مرشح الإصدار واختبار الأجهزة.
- `main`: المصدر المعتمد للنشر العام فقط.
- لا تدمج اختلافات `work` أو `release` تلقائيًا؛ راجع commits والاختبارات أولًا. لا تحذف الفروع القديمة إلا بعد توثيق أصلها وحفظ نسخة احتياطية وموافقة المالك.


## تصدير السجلات ونسخة إعدادات الخطط

تتضمن لوحة الإدارة أداتين محليتين للمدير الموثق:
- تصدير سجل التدقيق CSV حتى 1000 سجل عبر `list_audit_logs`، مع اقتباس الحقول وتحييد البادئات التي قد تنفذ كصيغ في Excel/Sheets.
- تنزيل ملف JSON لإعدادات العملة والحصص والخطط فقط. لا يُدرج `payment_methods` أو `account_reference` أو تعليمات الدفع في النسخة.

هذه الأدوات للقراءة/التصدير فقط، ولا تقوم باستعادة البيانات أو تعديلها. لا ترسل ملفات التصدير إلى قنوات عامة، ولا تخزنها في مخزن عام. كل طلب قراءة يظل محمياً عبر JWT والتحقق الخادمي من `users.is_admin`.
