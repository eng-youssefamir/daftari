# نشر «دفتري» على Google Play (دليل خطوة بخطوة)

> أساس العمل: التطبيق PWA يُغلَّف بتطبيق أندرويد من نوع TWA (Trusted Web Activity). الاشتراكات تمر عبر Play Billing بواجهة Digital Goods API، والأسعار تُحدَّد في Play Console وليس في الملفات.

## 0) ما الذي جُهّز في الملفات؟

| الملف | وظيفته |
|---|---|
| `os-pro.js` | منطق الحدود المجانية والاشتراك. أعلاه ثابت `CFG` فيه معرّف الحزمة ومعرّفات المنتجات وحدود النسخة المجانية |
| `twa-manifest.json` | إعدادات Bubblewrap الجاهزة (Play Billing مفعّل) |
| `manifest.json` | Manifest الويب (النطاق `/daftari/`، اختصارات) |
| `.well-known/assetlinks.json` | يُنشأ في خطوة 3 ويوضع في جذر نطاق المستخدم |
| `privacy.html` / `terms.html` | سياسة الخصوصية والشروط (املأ البريد قبل النشر) |
| `STORE-LISTING.md` | نصوص صفحة المتجر بالعربية والإنجليزية |

### ما الحدود الحالية؟ (تعدّلها من `CFG.free` في `os-pro.js`)
مشروعان، 3 عادات، 5 صفحات كتابة، 3 رسائل للمساعد كل 5 ساعات. كل شيء آخر مذكور في شاشة الاشتراك داخل التطبيق.

### معرّفات المنتجات (يجب أن تتطابق حرفيًا مع Play Console)
- `daftari_pro_monthly` اشتراك شهري
- `daftari_pro_yearly` اشتراك سنوي
- `daftari_pro_lifetime` منتج لمرة واحدة (شراء داخل التطبيق)

معرّف الحزمة الافتراضي `io.github.engyoussefamir.daftari`. إن غيّرته غيّره في ثلاثة أماكن: `os-pro.js` (`CFG.packageId`) و`twa-manifest.json` و`assetlinks.json`.

## 1) حساب المطوّر
1. أنشئ حساب Google Play Console (رسوم تسجيل لمرة واحدة) وأكمل التحقق من الهوية.
2. الحسابات الشخصية الجديدة تحتاج عادةً اختبارًا مغلقًا بـ 12 مختبرًا لمدة 14 يومًا قبل طلب الإنتاج. تأكد من الشرط الحالي في Play Console لأنه قد يتغير.
3. للأرباح: أنشئ «ملف المدفوعات» (Payments profile) وتأكد من أن بلدك مدعوم لاستلام الأرباح قبل أن تبني خطتك على الاشتراكات.

## 2) أنشئ ملف AAB
الأسهل:
```
npm i -g @bubblewrap/cli
mkdir daftari-android && cd daftari-android
cp /path/to/twa-manifest.json .
bubblewrap init --manifest=https://eng-youssefamir.github.io/daftari/manifest.json
bubblewrap build
```
الناتج `app-release-bundle.aab`. بديل بلا سطر أوامر: PWABuilder.com ثم فعّل Play Billing في الخيارات.

- ملف المفتاح `android.keystore` وكلمة مروره: احفظهما في مكان آمن خارج GitHub. **لا ترفعهما إلى المستودع ولا ترسلهما لأحد.**
- فعّل «Play App Signing» عند رفع أول إصدار (الافتراضي).

## 3) ربط النطاق بالتطبيق (assetlinks)
بدونه سيظهر شريط عنوان المتصفح داخل التطبيق ولن يعمل الشراء.
1. في Play Console: App integrity → App signing → انسخ **SHA-256 certificate fingerprint** لمفتاح التوقيع (مفتاح Google وليس مفتاح الرفع).
2. أنشئ الملف `.well-known/assetlinks.json` في **جذر مستودع `eng-youssefamir.github.io`** (وليس مستودع daftari):
```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "io.github.engyoussefamir.daftari",
    "sha256_cert_fingerprints": ["AA:BB:...:ZZ"]
  }
}]
```
3. أضف ملفًا فارغًا اسمه `.nojekyll` في جذر المستودع نفسه حتى لا يتجاهل GitHub Pages مجلد `.well-known`.
4. تحقق: افتح `https://eng-youssefamir.github.io/.well-known/assetlinks.json` في المتصفح.

## 4) أنشئ المنتجات في Play Console (هنا تحدّد الأسعار)
Monetize → Products:
1. **Subscriptions** → Create subscription → المعرّف `daftari_pro_monthly` → أضف Base plan واحدًا (Monthly, auto-renewing) وحدّد السعر. Play يحوّله تلقائيًا لعملات الدول ويمكنك تعديل كل بلد.
2. كرّر للمعرّف `daftari_pro_yearly` (Yearly).
3. **In-app products** → المعرّف `daftari_pro_lifetime` (سعر لمرة واحدة).
4. اجعل كل منتج Active. لكل اشتراك Base plan واحد فقط، لأن التطبيق يقرأ السعر بحسب معرّف المنتج.
5. التطبيق لا يحتوي أي سعر ثابت: يعرض السعر المحلي كما يرجعه Play.


### الأسعار المقترحة (تُكتب في Play Console فقط، لا في الملفات)

| المنتج | المعرّف | السعر المقترح (دولار) | ملاحظة |
|---|---|---|---|
| شهري | `daftari_pro_monthly` | 5.99 | لا تجعله أقل من 4.99 |
| سنوي | `daftari_pro_yearly` | 39.99 | يعادل نحو 3.33 شهرياً، أي خصم 44% عن الشهري. أضف «عرضاً تعريفياً» (Introductory offer): السنة الأولى 27.99 |
| مدى الحياة | `daftari_pro_lifetime` | 89.99 | شراء لمرة واحدة، أي نحو سنتين ونصف من الاشتراك السنوي |

- في Play Console ثم Pricing يمكنك تعديل سعر مصر وحدها (مثلاً سعر أقل لمصر) بدون تغيير الباقي.
- الخصم والعرض يُضبطان من Offers داخل كل اشتراك، ولا حاجة لتعديل الكود: التطبيق يعرض السعر الذي تُرجعه Google.

## 5) الاختبار قبل النشر
1. Settings → License testing: أضف بريدك. المشتريات من هذه الحسابات وهمية ولا تُحصَّل.
2. Testing → Internal testing: ارفع الـ AAB، أضف نفسك مختبرًا، ثبّت التطبيق من رابط الاختبار.
3. جرّب: فتح الشاشة (شاشة الاشتراك)، الشراء، إغلاق التطبيق وفتحه (يبقى برو)، «استعادة المشتريات»، الإلغاء من اشتراكات Play ثم عودة الحدود بعد انتهاء المدة.
4. جرّب على التطبيق ككل: التنبيهات تعمل **فقط والتطبيق مفتوح** (لا يوجد خادم إشعارات).

## 6) صفحة المتجر والامتثال
- نصوص المتجر في `STORE-LISTING.md`.
- Privacy policy URL: `https://eng-youssefamir.github.io/daftari/privacy.html` (استبدل العنصر `[CONTACT_EMAIL]` ببريد حقيقي أولًا).
- Ads: اختر «لا يحتوي إعلانات».
- Data safety: البيانات تبقى على الجهاز افتراضيًا. إن فعّل المستخدم المزامنة تُرسل نسخة مشفّرة أثناء النقل إلى Supabase، ويُرسَل نص المساعد إلى مزوّد الذكاء الاصطناعي الذي اختاره بمفتاحه. صرّح بذلك. الدفع يتم عبر Google ولا يصلك أي بيانات بطاقة.
- Content rating: استبيان بلا محتوى حساس. Target audience: 18 فأكثر أبسط وأسلم للاشتراكات.
- أضف لقطات شاشة (هاتف 2 على الأقل) وأيقونة 512 وصورة ميزة 1024×500.
- نص الاشتراك الواضح (السعر والتجديد التلقائي والإلغاء) موجود في شاشة الاشتراك والشروط.

## 7) أمان الاشتراك (مهم، اقرأه)
حاليًا التطبيق يحدد «برو» من جهة العميل: يسأل Play عن المشتريات عند كل فتح ويحفظ النتيجة محليًا (مع مهلة سماح 7 أيام). هذا يكفي للانطلاق، لكن مستخدمًا متمرسًا يمكنه تعديل بيانات متصفحه لتفعيل برو دون دفع. للحماية الكاملة أضف تحققًا من الخادم لاحقًا:
1. أنشئ Service Account في Google Cloud واربطه في Play Console (API access) بصلاحية قراءة المشتريات.
2. اجعل دالة خادم (مثل Supabase Edge Function) تستقبل `purchaseToken` وتسأل `purchases.subscriptionsv2.get` وتخزّن النتيجة لكل مستخدم.
3. **مفتاح الـ Service Account يوضع في أسرار الخادم فقط. لا في المستودع ولا في الملفات ولا في أي رسالة.**
هذا أمر اختياري الآن، وأخبرني إذا أردت أن أجهّزه.

## 8) النسخة على الويب
خارج تطبيق Play لا يمكن الشراء (سياسة Google تفرض Play Billing للمنتجات الرقمية داخل التطبيق). النسخة على الويب تعرض الحدود نفسها وتوجّه لصفحة التطبيق في Play. إن أردت إبقاء نسخة الويب مفتوحة بالكامل لنفسك ضع `openOutsidePlay: true` في `CFG` ثم لا تنشرها كذلك للعامة.

## 9) تحديثات لاحقة
ارفع AAB جديدًا بـ `appVersionCode` أعلى (`bubblewrap update` ثم `bubblewrap build`). تحديثات الويب تصل المستخدمين تلقائيًا دون نشر جديد لأن التطبيق يحمّل الصفحات من موقعك.
