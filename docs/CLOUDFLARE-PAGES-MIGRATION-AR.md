# نقل الموقع إلى Cloudflare Pages مع إبقاء المصدر خاصًا

## الهدف

يُبنى التطبيق من مستودع GitHub خاص، بينما يُنشر فقط مجلد الواجهة النهائي `dist/` على نطاق عام `*.pages.dev`. لا ننقل مستودع المصدر إلى مستودع عام. يدعم Cloudflare Pages ربط GitHub بالمستودعات الخاصة، ويتيح ضبط مجلد الإخراج `dist`.

## إعداد Cloudflare Pages

1. سجّل الدخول إلى https://dash.cloudflare.com/ وافتح **Workers & Pages**.
2. اختر **Create application → Pages → Connect to Git**، ثم اربط GitHub وحدد المستودع الوحيد `nasreldinkbk09260-art/Alwaha-Pro`.
3. اجعل فرع الإنتاج `main` فقط. لا تفعّل نشر معاينات كل الفروع/طلبات الدمج للعامة؛ عطّل Preview branch deployments أو احمها عبر Cloudflare Access.
4. اضبط الإعدادات:
   - Framework preset: None / Other
   - Root directory: `/` (repository root)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node.js: `24.18.0`، مثبت أيضًا في `.node-version`
5. لا تُضف أي سر Supabase أو توقيع Android إلى Variables الخاصة بالبناء. مفتاح `service_role` لا يدخل في واجهة العميل مطلقًا.
6. **تم التحقق:** عنوان الإنتاج هو `https://alwaha-pro.pages.dev`، ونشر commit `8ea61a688df7bd74e1e22a8993245e68cf1c45d0` اكتمل بنجاح بعد نقل التوزيع. اختُبرت صفحة `/official/` وصفحات الخصوصية والشروط وحذف الحساب من متصفح غير مسجل.

## لماذا ليس GitHub Pages؟

الموقع الحالي مرتبط بـGitHub Pages داخل مستودع المصدر. GitHub يوضح أن مواقع Pages المنشورة قد تُلغى تلقائيًا عند جعل المستودع خاصًا على GitHub Free، كما أن Pages غير مخصص لاستضافة خدمة SaaS تجارية مجانية. Cloudflare Pages يدعم Git integration مع مستودعات GitHub الخاصة وإخراج `dist` من أمر بناء مخصص.

## اختبارات القبول بعد النشر

- افتح عنوان Cloudflare من متصفح غير مسجل.
- اختبر `/`، و`/official/`، و`/official/privacy.html`، و`/official/terms.html`، و`/official/delete-account.html`.
- أنشئ حساب اختبار، واختبر تسجيل الدخول والخروج، ثم المحادثات والسوق والريلز حسب توفر اتصال الخدمة.
- اختبر تنزيل ملفات APK وSHA-256 وشهادة التوقيع من مستودع التوزيع العام.
- أضف عنوان Cloudflare الجديد إلى Supabase Auth URL Configuration وRedirect URLs إذا كانت أي تدفقات مصادقة تعتمد على redirect، مع إبقاء العنوان القديم حتى نجاح التحقق.
- تحقق من Manifest وService Worker والتثبيت PWA ضمن مسار النطاق الجديد.
- احتفظ بالموقع القديم حتى ينجح الجديد، ثم حدّث الرابط المختصر وأي روابط خارجية.

## ملاحظات الخصوصية

النشر العام يتضمن شيفرة الواجهة التي ينفذها متصفح المستخدم؛ لذلك يمكن تحليل ملفات JavaScript العامة حتى مع إغلاق مستودع المصدر. لا تضع أسرار الخادم أو مفاتيح التوقيع أو منطق التفويض الحساس في الواجهة. الأسرار والعمليات الحساسة تبقى في Supabase Edge Functions والخادم.
