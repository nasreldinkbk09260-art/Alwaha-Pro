# تقرير قبول الإصدار — Alwaha-Pro 3.0.4 Beta 1486
**تاريخ التحقق:** 7 ديسمبر 2026  
**المصدر:** `nasreldinkbk09260-art/Alwaha-Pro`  
**التوزيع العام:** `nasreldinkbk09260-art/Alwaha-Pro-Distribution`

## 1. حالة الفروع
الفروع التشغيلية المعتمدة فقط:
- `work`: `e452c6ba3f1ba46daffa3172112887c2495df8bc`
- `release`: `26160c952744c79ae3b03e4434259b7311836724`
- `main`: `9af7935915acc3c6438f562e2d8313a919534a58`

شجرة الملفات الثلاثة عند التحقق كانت متطابقة (tree SHA: `a1b90aa964fd4ed507558dd153e24e6b18026f5b`). الرؤوس تختلف بسبب سجل الدمج فقط. لا حذف للفروع التاريخية ولا force-push ولا إعادة كتابة للتاريخ.

## 2. إصدار Android العام
- GitHub Actions run: [47691446600](https://github.com/nasreldinkbk09260-art/Alwaha-Pro/actions/runs/47691446600)
- Build number / versionCode: `1486`
- Commit: `9af7935915acc3c6438f562e2d8313a919534a58`
- الهوية: `pro.alwaha.app`
- الإصدار: `3.0.4`
- target SDK: `36`
- التوقيع: تحقق APK Signature Scheme v2 بنجاح، وتحقق AAB عبر jarsigner.
- بصمة شهادة APK SHA-256: `41d039324101241546173f196c0f781ec23b33003ca7d7be2eca5dc329a925fb`
- Artifact APK/AAB CI: `16004379063`
- Artifact قبول Chromium: `16004997988`
- إصدار التوزيع العام: [v3.0.4-beta.1486](https://github.com/nasreldinkbk09260-art/Alwaha-Pro-Distribution/releases/tag/v3.0.4-beta.1486)
- APK SHA-256 (قيمة GitHub asset digest): `50682b4de63e98ae6918d53490e00172c3a57e8879647a9c9ff2f4a90192e246`
- حجم APK: 25,566,450 bytes.
- الأصول المرفقة: APK، sidecar SHA-256، وملف بصمة شهادة التوقيع.

## 3. لوحة الإدارة المستقلة
- GitHub Actions run: [47691446649](https://github.com/nasreldinkbk09260-art/Alwaha-Pro/actions/runs/47691446649)
- Build number / versionCode: `56`
- الهوية: `pro.alwaha.admin`
- الإصدار: `1.0.0`
- target / compile API: `36`
- Artifact CI: `16005491101`
- الإصدار: [admin-v1.0.0-beta.56](https://github.com/nasreldinkbk09260-art/Alwaha-Pro/releases/tag/admin-v1.0.0-beta.56)
- APK SHA-256 (GitHub asset digest): `d842fa09aa09c7f7994ba27fde875685d62ca8ed8e8fbc2eef58009cc06b069f`
- AAB SHA-256 (GitHub asset digest): `00ab996b75615ebf97b60efb874faad53302a455361e8d35d276a2a40147a1bc`
- فحص لوحة الإدارة: `ADMIN_APP_AUDIT=PASS (40 checks)`.
- APK وAAB تحققا من التوقيع، وحزمة الإدارة منفصلة عن التطبيق العام. تثبيتها لا يمنح صلاحية إدارية؛ الخادم يتحقق من `users.is_admin`.

## 4. نتائج CI المثبتة
في run 1486 اكتملت جميع jobs المطلوبة بنجاح، ومنها:
- فحص Git history للأسرار.
- اختبار PostgreSQL للترحيلات وسياسات السوق على قاعدة مؤقتة.
- تدقيقات الصلاحيات والأمان والخصوصية والحسابات والحذف والدردشة والألعاب والمكالمات وواجهات الإدارة.
- فحص ثغرات الاعتماديات: صفر ثغرات في نتائج التدقيق الأخيرة.
- `MARKETPLACE_BUY_SELL_ACCEPTANCE=PASS (56 checks)`.
- `MARKETPLACE_GUEST_ACCESS_AUDIT=PASS`.
- `MARKETPLACE_DELIVERY_AUDIT=PASS`.
- `BUTTON_ROUTE_INVENTORY=PASS (207 buttons; 184 inline; 4 form-submit; 19 bound)`.
- `BROWSER_VISUAL_ACCEPTANCE=PASS`.
- `ADMIN_APP_AUDIT=PASS (40 checks)`.
- بناء الويب، قبول Chromium، بناء APK/AAB، التوقيع، النشر العام، والتحقق من مخرجات الموقع اكتملت بنجاح.

هذه نتائج CI ومحاكاة متصفح، وليست بديلاً عن اختبار أجهزة Android حقيقية.

## 5. تحقق Supabase الإنتاجي — قراءة فقط
المشروع `kjuixjdtqwcsnxefftrt` كان `ACTIVE_HEALTHY`، PostgreSQL 17.6.1.155.
- سجل الترحيلات يحتوي على `20261206191548` باسم `marketplace_guest_buyer_permanent_seller_20261206`؛ ترحيل صلاحيات المشتري الزائر مسجل بالفعل في الإنتاج.
- 38 جدولاً عاماً ظاهرة في قائمة الجداول، و34 منها RLS مفعّل؛ لم يُجرَ أي تغيير على مخطط الإنتاج في هذه المراجعة.
- فحص السياسات أكد قراءة عامة للمنشورات والتعليقات والمنتجات، وقيوداً منفصلة للضيف على محادثات السوق ورسائله، مع سياسات RESTRICTIVE تمنع الضيف من النشر والبيع.
- سياسات تخزين الملفات تمنع الرفع والتعديل والحذف للضيف؛ سياسات الملكية القديمة على دور public تتطلب `auth.uid() = owner`، كما توجد قيود دائمة للحسابات المصادق عليها.
- لم يُعثر على أي حساب Auth مجهول في قاعدة البيانات وقت الفحص (`anonymous_auth_users=0`). هذا لا يثبت أن خيار Anonymous Sign-ins معطّل؛ يلزم التحقق من إعداد Auth ثم تجربة فعلية.
- لم تُنشر Edge Functions جديدة في هذه الجولة.
- لم تُشغّل أي عملية كتابة أو حذف على بيانات الإنتاج.

## 6. ملاحظات أمنية غير مانعة للبناء
- لم تظهر مشكلات أمنية حرجة في فحص Supabase الحالي.
- تحذير حماية كلمات المرور المسرّبة ما زال قائماً في إعدادات Auth.
- توجد تحذيرات أداء RLS مرتبطة بإعادة تقييم دوال auth داخل السياسات (50 حالة متأثرة)، وتحذير سياسة UPDATE سماحية متعددة على `market_transactions`. لا تُعدّل السياسات عشوائياً؛ يلزم تحسين مستقل مع اختبارات عدم تغيير الصلاحيات.
- لا توجد بيانات مستخدمين مجهولين حالياً في Auth؛ اختبر تفعيل Anonymous Sign-ins في لوحة Supabase قبل تجربة الشراء كزائر.

## 7. النشر والموقع الرسمي
- صفحة الإصدارات العامة: [Alwaha-Pro-Distribution Releases](https://github.com/nasreldinkbk09260-art/Alwaha-Pro-Distribution/releases)
- الموقع الرسمي الموثق في إعداد Cloudflare Pages: https://alwaha-pro.pages.dev/
- CI تحقّق من بناء مخرجات Cloudflare Pages وروابط التوزيع، لكنه لا يعرض نتيجة نشر Cloudflare نفسها؛ يجب تأكيد آخر deployment داخل لوحة Cloudflare Pages.
- لم يعد GitHub Pages رابط التنزيل الرسمي؛ الموقع يجب أن يوجّه إلى مستودع التوزيع العام.

## 8. حدود القبول المتبقية
1. تفعيل/التحقق من Anonymous Sign-ins في Supabase Auth، ثم اختبار زائر فعلي على جهازين/متصفحين، مع بائع دائم.
2. اختبار تحديث APK فوق النسخة المثبتة والتأكد من عدم طلب إزالة التطبيق؛ بصمة الشهادة أعلاه مطابقة للبصمة المعروفة سابقاً `41d039...`.
3. تنفيذ اختبارات الأجهزة الحقيقية F01–F22 على هاتفين، وثلاثة أجهزة لمسار Mesh، وتسجيل الأدلة. لا تسجل نجاحاً اعتماداً على CI.
4. تأكيد نشر آخر نسخة من الموقع في Cloudflare Pages.
5. المستودع المصدر `Alwaha-Pro` ما زال عاماً حسب GitHub API وقت الفحص. سياسة المالك السابقة تطلب إبقاء المصدر خاصاً والتوزيع عاماً؛ لا تغيّر الرؤية قبل التأكد من أن Cloudflare GitHub App لديه وصول خاص للمستودع، ثم نفّذ تغيير الرؤية من إعدادات GitHub. مستودع التوزيع العام يبقى عاماً.

## 9. قرار الإصدار
**الحالة:** إصدار Beta 1486 مبني وموقّع ومنشور في مستودع التوزيع العام، ولوحة الإدارة Beta 56 مبنية وموقّعة ومنشورة. الفروع الثلاثة تحمل شجرة المصدر نفسها. لا يعلن القبول الميداني أو تفعيل Auth للضيف أو نشر Cloudflare الأخير مكتملاً حتى تنفيذ البنود المتبقية أعلاه.

**قاعدة الاستمرار:** كل إصلاح جديد يبدأ على `work` مع اختبار regression، ثم `release`، ثم `main` بعد نجاح البوابات. تبقى الفروع التاريخية للقراءة فقط، ولا ينشأ فرع رابع.
