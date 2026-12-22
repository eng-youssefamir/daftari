# حزمة تحديث واجهة دفتري (AI Theme Patch)

الملفات المرفقة في هذا الأرشيف:
- `os-ai-theme.css`: مظهر متدرج متحرك بألوان الذكاء الاصطناعي + بطاقات زجاجية + دعم `prefers-reduced-motion`.
- `os-ai-enhancements.js`: إزالة تلميح السلاش (`/`) من البحث وإضافة أيقونات SVG بجانب العناوين.
- `os-patch-snippet.html`: سطرا الربط المطلوب إضافتهما داخل `os.html`.

ملاحظة: لا يتضمن هذا الأرشيف ملفاتك الأصلية الكاملة من GitHub لأنها لم تُرفق في المحادثة.

خطوات الرفع إلى GitHub:
1. انسخ `os-ai-theme.css` و`os-ai-enhancements.js` إلى مجلد `daftari/` في مستودعك.
2. أضف سطري الربط من `os-patch-snippet.html` داخل `os.html`.
3. نفّذ:
   git add os.html os-ai-theme.css os-ai-enhancements.js
   git commit -m "ui: add AI aurora theme, icons, and remove slash search hint"
   git push origin main
